using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MawethuGym.Web.Data;
using MawethuGym.Web.Models;
using MawethuGym.Web.ViewModels;

namespace MawethuGym.Web.Controllers;

public class StaffController : Controller
{
    private const double FaceMatchThreshold = 0.45;
    private const string BiometricConsentNoticeVersion = "biometric-notice-v1";
    private readonly ApplicationDbContext _context;
    private readonly IDataProtector _faceTemplateProtector;
    private readonly ILogger<StaffController> _logger;

    public StaffController(
        ApplicationDbContext context,
        IDataProtectionProvider dataProtectionProvider,
        ILogger<StaffController> logger)
    {
        _context = context;
        _faceTemplateProtector = dataProtectionProvider.CreateProtector("MawethuGym.MemberFaceTemplate.v1");
        _logger = logger;
    }

    private bool IsStaffAuthenticated() =>
        HttpContext.Session.GetInt32("StaffId").HasValue &&
        HttpContext.Session.GetString("StaffRole") is "Admin" or "FrontDesk" or "Staff";

    [HttpGet("/dashboard", Name = "StaffDashboard")]
    public async Task<IActionResult> Dashboard()
    {
        if (!IsStaffAuthenticated()) return RedirectToAction("Login", "Home");

        var today = DateTime.UtcNow.Date;
        var members = await _context.Members.OrderBy(m => m.FullName).ToListAsync();
        var todayCheckIns = await _context.CheckIns
            .Include(c => c.Member)
            .Where(c => c.Timestamp >= today && c.Timestamp < today.AddDays(1))
            .OrderByDescending(c => c.Timestamp)
            .ToListAsync();
        var model = new StaffDashboardViewModel
        {
            Members = members,
            TodayCheckIns = todayCheckIns
        };
        ViewData["ActiveMembers"] = members.Count(member => member.ExpiryDate.Date >= today);
        return View("~/Views/Staff/Dashboard.cshtml", model);
    }

    [ResponseCache(Location = ResponseCacheLocation.None, NoStore = true)]
    [HttpGet("/scan", Name = "FaceScanner")]
    public IActionResult FaceScanner()
    {
        if (!IsStaffAuthenticated()) return RedirectToAction("Login", "Home");
        return View("~/Views/Staff/FaceScanner.cshtml");
    }

    [HttpGet]
    [ResponseCache(Location = ResponseCacheLocation.None, NoStore = true)]
    public async Task<IActionResult> BiometricMembers()
    {
        if (!IsStaffAuthenticated()) return Unauthorized();

        var today = DateTime.UtcNow.Date;
        var members = await _context.Members
            .AsNoTracking()
            .OrderBy(member => member.FullName)
            .Select(member => new
            {
                member.Id,
                member.MemberNumber,
                member.FullName,
                member.ExpiryDate,
                IsActive = member.ExpiryDate.Date >= today,
                member.BiometricConsentGiven,
                member.FaceDescriptorJson
            })
            .ToListAsync();

        var latestConsentRecordIds = await _context.BiometricConsentRecords
            .GroupBy(record => record.MemberId)
            .Select(group => group.Max(record => record.Id))
            .ToListAsync();
        var latestConsents = await _context.BiometricConsentRecords
            .Where(record => latestConsentRecordIds.Contains(record.Id))
            .ToDictionaryAsync(record => record.MemberId, record => record.ConsentGiven);

        return Ok(members.Select(member =>
        {
            var hasCurrentConsent = member.BiometricConsentGiven &&
                latestConsents.TryGetValue(member.Id, out var latestConsent) &&
                latestConsent;
            return new
            {
                member.Id,
                member.MemberNumber,
                member.FullName,
                member.ExpiryDate,
                isActive = member.IsActive,
                biometricConsentGiven = hasCurrentConsent,
                hasFaceTemplate = member.FaceDescriptorJson != null
            };
        }));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> RecordBiometricConsent(int memberId, bool consentGiven)
    {
        if (!IsStaffAuthenticated()) return Unauthorized();
        if (!consentGiven)
        {
            return BadRequest(new { message = "Explicit member consent is required before starting face enrollment." });
        }

        var member = await _context.Members.FindAsync(memberId);
        if (member == null) return NotFound(new { message = "Member was not found." });
        if (member.ExpiryDate.Date < DateTime.UtcNow.Date)
        {
            return Conflict(new { message = "Renew the member's expired membership before enrolling face check-in." });
        }

        _context.BiometricConsentRecords.Add(new BiometricConsentRecord
        {
            MemberId = member.Id,
            RecordedByStaffId = HttpContext.Session.GetInt32("StaffId"),
            ConsentGiven = true,
            RecordedAtUtc = DateTime.UtcNow,
            NoticeVersion = BiometricConsentNoticeVersion
        });
        member.BiometricConsentGiven = true;
        await _context.SaveChangesAsync();

        return Ok(new { message = "Member consent was recorded. The camera can now be started." });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    [RequestSizeLimit(8192)]
    public async Task<IActionResult> EnrollBiometric(int memberId, string? descriptorJson)
    {
        if (!IsStaffAuthenticated()) return Unauthorized();
        if (!TryReadFaceDescriptor(descriptorJson, out _))
        {
            return BadRequest(new { message = "A valid face scan is required. Try capturing again in good lighting." });
        }

        var member = await _context.Members.FindAsync(memberId);
        if (member == null) return NotFound(new { message = "Member was not found." });
        if (member.ExpiryDate.Date < DateTime.UtcNow.Date)
        {
            return Conflict(new { message = "Renew the member's expired membership before enrolling face check-in." });
        }
        var latestConsent = await _context.BiometricConsentRecords
            .Where(record => record.MemberId == member.Id)
            .OrderByDescending(record => record.Id)
            .FirstOrDefaultAsync();
        if (!member.BiometricConsentGiven || latestConsent?.ConsentGiven != true)
        {
            return BadRequest(new { message = "Record the member's informed consent before enrolling a face template." });
        }

        member.FaceDescriptorJson = _faceTemplateProtector.Protect(descriptorJson!);
        await _context.SaveChangesAsync();

        return Ok(new { message = $"Face check-in is enabled for {member.MemberNumber}." });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> WithdrawBiometricConsent(int memberId)
    {
        if (!IsStaffAuthenticated()) return Unauthorized();

        var member = await _context.Members.FindAsync(memberId);
        if (member == null) return NotFound(new { message = "Member was not found." });

        _context.BiometricConsentRecords.Add(new BiometricConsentRecord
        {
            MemberId = member.Id,
            RecordedByStaffId = HttpContext.Session.GetInt32("StaffId"),
            ConsentGiven = false,
            RecordedAtUtc = DateTime.UtcNow,
            NoticeVersion = BiometricConsentNoticeVersion
        });
        member.BiometricConsentGiven = false;
        member.FaceDescriptorJson = null;
        await _context.SaveChangesAsync();

        return Ok(new { message = $"Face data for {member.MemberNumber} has been deleted." });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    [RequestSizeLimit(8192)]
    public async Task<IActionResult> CheckInWithBiometric(string? descriptorJson)
    {
        if (!IsStaffAuthenticated()) return Unauthorized();
        if (!TryReadFaceDescriptor(descriptorJson, out var scannedDescriptor))
        {
            return BadRequest(new { message = "No clear face scan was received. Try again or use manual check-in." });
        }

        var latestConsentRecordIds = await _context.BiometricConsentRecords
            .GroupBy(record => record.MemberId)
            .Select(group => group.Max(record => record.Id))
            .ToListAsync();
        var currentConsentMemberIds = await _context.BiometricConsentRecords
            .Where(record => latestConsentRecordIds.Contains(record.Id) && record.ConsentGiven)
            .Select(record => record.MemberId)
            .ToListAsync();
        var enrolledMembers = await _context.Members
            .Where(member => member.BiometricConsentGiven && member.FaceDescriptorJson != null)
            .Where(member => currentConsentMemberIds.Contains(member.Id))
            .Select(member => new { Member = member, ProtectedDescriptor = member.FaceDescriptorJson })
            .ToListAsync();

        var matches = new List<(Member Member, double Distance)>();
        foreach (var entry in enrolledMembers)
        {
            if (!TryUnprotectFaceDescriptor(entry.ProtectedDescriptor, out var enrolledDescriptor))
            {
                _logger.LogWarning("Skipping an unreadable face template for member {MemberId}.", entry.Member.Id);
                continue;
            }

            matches.Add((entry.Member, FaceDistance(scannedDescriptor, enrolledDescriptor)));
        }

        var bestMatches = matches.OrderBy(match => match.Distance).Take(2).ToList();
        if (bestMatches.Count == 0 || bestMatches[0].Distance > FaceMatchThreshold)
        {
            return NotFound(new { message = "No enrolled member matched. Use the manual check-in option if needed." });
        }
        if (bestMatches.Count > 1 && bestMatches[1].Distance - bestMatches[0].Distance < 0.08)
        {
            return Conflict(new { message = "The face scan was ambiguous. Ask the member to try again or use manual check-in." });
        }

        var member = bestMatches[0].Member;
        var now = DateTime.UtcNow;
        if (member.ExpiryDate.Date < now.Date)
        {
            return Conflict(new { message = $"{member.MemberNumber}'s membership has expired. Check-in was not recorded." });
        }

        var today = now.Date;
        var recentCheckIn = await _context.CheckIns
            .Where(checkIn => checkIn.MemberId == member.Id &&
                              checkIn.Timestamp >= today &&
                              checkIn.Timestamp < today.AddDays(1))
            .OrderByDescending(checkIn => checkIn.Timestamp)
            .FirstOrDefaultAsync();
        if (recentCheckIn != null)
        {
            return Ok(new
            {
                memberId = member.Id,
                memberNumber = member.MemberNumber,
                fullName = member.FullName,
                timestamp = recentCheckIn.Timestamp,
                alreadyCheckedIn = true
            });
        }

        var checkIn = new CheckIn
        {
            MemberId = member.Id,
            Timestamp = now,
            Method = "Face"
        };
        _context.CheckIns.Add(checkIn);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            memberId = member.Id,
            memberNumber = member.MemberNumber,
            fullName = member.FullName,
            timestamp = checkIn.Timestamp,
            alreadyCheckedIn = false
        });
    }

    [HttpGet("/roster", Name = "MemberRoster")]
    public async Task<IActionResult> Members(string? search)
    {
        if (!IsStaffAuthenticated()) return RedirectToAction("Login", "Home");

        var members = _context.Members.AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var query = search.Trim();
            members = members.Where(m => m.FullName.Contains(query) ||
                                         m.MemberNumber.Contains(query) ||
                                         m.Email.Contains(query) ||
                                         m.Phone.Contains(query));
        }
        return View("~/Views/Member/Members.cshtml", await members.OrderBy(m => m.FullName).ToListAsync());
    }

    [HttpGet("/check-ins", Name = "CheckInRegister")]
    public async Task<IActionResult> GymRegister()
    {
        if (!IsStaffAuthenticated()) return RedirectToAction("Login", "Home");
        var today = DateTime.UtcNow.Date;
        var checkIns = await _context.CheckIns
            .Include(c => c.Member)
            .Where(c => c.Timestamp >= today && c.Timestamp < today.AddDays(1))
            .OrderByDescending(c => c.Timestamp)
            .ToListAsync();
        return View("~/Views/Member/GymRegister.cshtml", checkIns);
    }

    [HttpGet("/settings", Name = "PortalSettings")]
    public IActionResult Settings()
    {
        if (!IsStaffAuthenticated()) return RedirectToAction("Login", "Home");
        return View("~/Views/Member/Settings.cshtml");
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> RegisterClient(
        string fullName,
        string memberNumber,
        string email,
        string phone,
        string planType)
    {
        if (!IsStaffAuthenticated()) return RedirectToAction("Login", "Home");

        if (string.IsNullOrWhiteSpace(fullName) || fullName.Length > 100 ||
            string.IsNullOrWhiteSpace(memberNumber) || memberNumber.Length > 20 ||
            string.IsNullOrWhiteSpace(email) || email.Length > 254 || string.IsNullOrWhiteSpace(planType) ||
            !IsValidPlan(planType) || !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email))
        {
            TempData["Error"] = "Complete all required member fields.";
            return RedirectToAction(nameof(Dashboard));
        }

        memberNumber = memberNumber.Trim().ToUpperInvariant();
        email = email.Trim().ToLowerInvariant();
        if (await _context.Members.AnyAsync(m => m.MemberNumber == memberNumber || m.Email.ToLower() == email))
        {
            TempData["Error"] = "That member number or email is already registered.";
            return RedirectToAction(nameof(Dashboard));
        }

        var staffId = HttpContext.Session.GetInt32("StaffId");
        var now = DateTime.UtcNow;
        var member = new Member
        {
            FullName = fullName.Trim(),
            MemberNumber = memberNumber,
            Email = email,
            Phone = phone?.Trim() ?? string.Empty,
            PlanType = planType,
            ExpiryDate = ExpiryForPlan(now, planType),
            RegisteredByStaffId = staffId
        };
        _context.Members.Add(member);

        await _context.SaveChangesAsync();
        TempData["Success"] = $"Member {member.MemberNumber} was registered. Face check-in is optional and requires the member's consent.";
        return Redirect($"/scan?mode=enroll&memberId={member.Id}");
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> CheckIn(int memberId)
    {
        if (!IsStaffAuthenticated()) return RedirectToAction("Login", "Home");

        var member = await _context.Members.FindAsync(memberId);
        if (member == null)
        {
            TempData["Error"] = "Member was not found.";
            return RedirectToAction(nameof(Dashboard));
        }
        if (member.ExpiryDate.Date < DateTime.UtcNow.Date)
        {
            TempData["Error"] = $"{member.FullName}'s membership has expired. Check-in was not recorded.";
            return RedirectToAction(nameof(Dashboard));
        }

        _context.CheckIns.Add(new CheckIn
        {
            MemberId = member.Id,
            Timestamp = DateTime.UtcNow,
            Method = "Manual"
        });
        await _context.SaveChangesAsync();
        TempData["Success"] = $"{member.FullName} checked in.";
        return RedirectToAction(nameof(Dashboard));
    }

    private static DateTime ExpiryForPlan(DateTime start, string planType) =>
        start.AddMonths(planType switch
        {
            "3 Months" => 3,
            "6 Months" => 6,
            "1 Year" => 12,
            _ => 1
        });

    private static bool IsValidPlan(string planType) =>
        planType is "1 Month" or "3 Months" or "6 Months" or "1 Year";

    private bool TryUnprotectFaceDescriptor(string? protectedDescriptor, out float[] descriptor)
    {
        descriptor = [];
        if (string.IsNullOrWhiteSpace(protectedDescriptor)) return false;

        try
        {
            var json = _faceTemplateProtector.Unprotect(protectedDescriptor);
            return TryReadFaceDescriptor(json, out descriptor);
        }
        catch (CryptographicException)
        {
            return false;
        }
    }

    private static bool TryReadFaceDescriptor(string? descriptorJson, out float[] descriptor)
    {
        descriptor = [];
        if (string.IsNullOrWhiteSpace(descriptorJson) || descriptorJson.Length > 4096) return false;

        try
        {
            var parsed = JsonSerializer.Deserialize<float[]>(descriptorJson);
            if (parsed is not { Length: 128 } || parsed.Any(value => !float.IsFinite(value) || Math.Abs(value) > 2))
            {
                return false;
            }

            descriptor = parsed;
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static double FaceDistance(IReadOnlyList<float> first, IReadOnlyList<float> second)
    {
        var squaredDistance = 0d;
        for (var index = 0; index < first.Count; index++)
        {
            var difference = first[index] - second[index];
            squaredDistance += difference * difference;
        }

        return Math.Sqrt(squaredDistance);
    }
}
