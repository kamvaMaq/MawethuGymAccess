using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.Sqlite;
using MailKit.Net.Smtp;
using MawethuGym.Web.Models;
using MawethuGym.Web.Data;
using MawethuGym.Web.Services;
using MawethuGym.Web.ViewModels;

namespace MawethuGym.Web.Controllers;

public class HomeController : Controller
{
    private readonly ApplicationDbContext _context;
    private readonly PasswordHasher<Staff> _passwordHasher = new();
    private readonly PasswordHasher<Member> _memberPasswordHasher = new();
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;
    private readonly IPasswordResetEmailSender _passwordResetEmailSender;
    private readonly ILogger<HomeController> _logger;

    public HomeController(
        ApplicationDbContext context,
        IConfiguration configuration,
        IWebHostEnvironment environment,
        IPasswordResetEmailSender passwordResetEmailSender,
        ILogger<HomeController> logger)
    {
        _context = context;
        _configuration = configuration;
        _environment = environment;
        _passwordResetEmailSender = passwordResetEmailSender;
        _logger = logger;
    }

    [HttpGet("/", Name = "Home")]
    public IActionResult Index()
    {
        var model = new LandingPageViewModel
        {
            LocationUrl = _configuration["Gym:LocationUrl"]
                ?? throw new InvalidOperationException("The gym location URL is not configured."),
            Plans =
            [
                new MembershipPriceViewModel
                {
                    Name = "1 Month",
                    Price = "R260",
                    Description = "A flexible way to get started."
                },
                new MembershipPriceViewModel
                {
                    Name = "3 Months",
                    Price = "R480",
                    Description = "Build a steady training routine.",
                    Featured = true
                },
                new MembershipPriceViewModel
                {
                    Name = "6 Months",
                    Price = "R900",
                    Description = "More time to work toward your goals."
                },
                new MembershipPriceViewModel
                {
                    Name = "1 Year",
                    Price = "Contact us",
                    Description = "Ask the team about annual membership."
                }
            ]
        };
        return View("~/Views/Home/Index.cshtml", model);
    }

    [HttpGet("/login", Name = "Login")]
    public IActionResult Login()
    {
        return View("~/Views/Home/Login.cshtml");
    }

    [HttpGet("/forgot-password", Name = "ForgotPassword")]
    [EnableRateLimiting("password-recovery")]
    [ResponseCache(Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult ForgotPassword()
    {
        return View("~/Views/Home/ForgotPassword.cshtml", new ForgotPasswordViewModel());
    }

    [HttpPost("/forgot-password")]
    [ValidateAntiForgeryToken]
    [EnableRateLimiting("password-recovery")]
    [RequestSizeLimit(8192)]
    [ResponseCache(Location = ResponseCacheLocation.None, NoStore = true)]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordViewModel model)
    {
        if (!ModelState.IsValid)
        {
            return View("~/Views/Home/ForgotPassword.cshtml", model);
        }

        Uri publicBaseUrl;
        try
        {
            publicBaseUrl = GetPasswordRecoveryBaseUrl();
        }
        catch (InvalidOperationException exception)
        {
            _logger.LogError(exception, "Password recovery is unavailable because its public URL is not configured.");
            ModelState.AddModelError(string.Empty, "Password recovery is temporarily unavailable. Please contact gym staff.");
            return View("~/Views/Home/ForgotPassword.cshtml", model);
        }

        var email = model.Email.Trim().ToLowerInvariant();
        var staffAccounts = await _context.Staff
            .Where(account => account.Username.ToLower() == email ||
                              account.Email != null && account.Email.ToLower() == email)
            .ToListAsync();
        var members = await _context.Members
            .Where(account => account.Email.ToLower() == email)
            .ToListAsync();
        var now = DateTime.UtcNow;
        var pendingEmails = new List<(string Email, string Token)>();

        await using (var transaction = await _context.Database.BeginTransactionAsync())
        {
            foreach (var staff in staffAccounts)
            {
                if (await HasRecentPasswordResetAsync(staff.Id, memberId: null, now.AddMinutes(-2)))
                {
                    continue;
                }

                await InvalidatePendingPasswordResetsAsync(staffId: staff.Id, memberId: null, now);
                pendingEmails.Add(CreatePasswordReset(staffId: staff.Id, memberId: null, staff.Email ?? email, now));
            }

            foreach (var member in members)
            {
                if (await HasRecentPasswordResetAsync(staffId: null, member.Id, now.AddMinutes(-2)))
                {
                    continue;
                }

                await InvalidatePendingPasswordResetsAsync(staffId: null, memberId: member.Id, now);
                pendingEmails.Add(CreatePasswordReset(staffId: null, memberId: member.Id, email, now));
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
        }

        foreach (var pendingEmail in pendingEmails)
        {
            var resetUrl = new Uri(publicBaseUrl, $"/reset-password?token={Uri.EscapeDataString(pendingEmail.Token)}");
            try
            {
                await _passwordResetEmailSender.SendAsync(pendingEmail.Email, resetUrl.AbsoluteUri);
            }
            catch (Exception exception) when (IsEmailDeliveryException(exception))
            {
                _logger.LogError(exception, "Password recovery email could not be delivered.");
            }
        }

        TempData["PasswordResetRequestMessage"] =
            "If an account matches that email address, we’ll send a password reset link. Check your inbox and spam folder.";
        return RedirectToAction(nameof(ForgotPassword));
    }

    [HttpGet("/reset-password", Name = "ResetPassword")]
    [EnableRateLimiting("password-recovery")]
    [ResponseCache(Location = ResponseCacheLocation.None, NoStore = true)]
    public async Task<IActionResult> ResetPassword(string? token)
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 128 ||
            await FindValidPasswordResetAsync(token) == null)
        {
            return NotFound();
        }

        return View("~/Views/Home/ResetPassword.cshtml", new ResetPasswordViewModel { Token = token });
    }

    [HttpPost("/reset-password")]
    [ValidateAntiForgeryToken]
    [EnableRateLimiting("password-recovery")]
    [RequestSizeLimit(8192)]
    [ResponseCache(Location = ResponseCacheLocation.None, NoStore = true)]
    public async Task<IActionResult> ResetPassword(ResetPasswordViewModel model)
    {
        if (string.IsNullOrWhiteSpace(model.Token) || model.Token.Length > 128)
        {
            return NotFound();
        }

        var resetRecord = await FindValidPasswordResetAsync(model.Token);
        if (resetRecord == null)
        {
            return NotFound();
        }

        if (!ModelState.IsValid)
        {
            return View("~/Views/Home/ResetPassword.cshtml", model);
        }

        var now = DateTime.UtcNow;
        await using var transaction = await _context.Database.BeginTransactionAsync();
        var tokenHash = HashPasswordResetToken(model.Token);
        var consumed = await _context.PasswordResetRecords
            .Where(record => record.Id == resetRecord.Id &&
                             record.TokenHash == tokenHash &&
                             record.UsedAtUtc == null &&
                             record.ExpiresAtUtc > now)
            .ExecuteUpdateAsync(updates => updates.SetProperty(record => record.UsedAtUtc, now));
        if (consumed != 1)
        {
            await transaction.RollbackAsync();
            return NotFound();
        }

        if (resetRecord.Staff != null)
        {
            resetRecord.Staff.PasswordHash = _passwordHasher.HashPassword(resetRecord.Staff, model.Password);
            resetRecord.Staff.UpdatedAt = now;
            await InvalidatePendingPasswordResetsAsync(resetRecord.StaffId, memberId: null, now);
        }
        else if (resetRecord.Member != null)
        {
            resetRecord.Member.PasswordHash = _memberPasswordHasher.HashPassword(resetRecord.Member, model.Password);
            await InvalidatePendingPasswordResetsAsync(staffId: null, resetRecord.MemberId, now);
        }
        else
        {
            await transaction.RollbackAsync();
            return NotFound();
        }

        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
        TempData["PasswordResetSuccess"] = "Your password was changed. Sign in with your new password.";
        return RedirectToAction(nameof(Login));
    }

    [HttpGet("/recover-admin", Name = "AdminRecovery")]
    [EnableRateLimiting("admin-recovery")]
    [ResponseCache(Location = ResponseCacheLocation.None, NoStore = true)]
    public async Task<IActionResult> RecoverAdmin()
    {
        var recoveryToken = GetConfiguredAdminRecoveryToken();
        if (recoveryToken == null || await IsAdminRecoveryTokenUsedAsync(recoveryToken))
        {
            return NotFound();
        }

        return View("~/Views/Home/RecoverAdmin.cshtml", new AdminRecoveryViewModel());
    }

    [HttpPost("/recover-admin")]
    [ValidateAntiForgeryToken]
    [EnableRateLimiting("admin-recovery")]
    [RequestSizeLimit(8192)]
    public async Task<IActionResult> RecoverAdmin(AdminRecoveryViewModel model)
    {
        var recoveryToken = GetConfiguredAdminRecoveryToken();
        if (recoveryToken == null)
        {
            return NotFound();
        }

        if (!ModelState.IsValid)
        {
            return View("~/Views/Home/RecoverAdmin.cshtml", model);
        }

        var suppliedTokenHash = HashAdminRecoveryToken(model.Token);
        var configuredTokenHash = HashAdminRecoveryToken(recoveryToken);
        if (!CryptographicOperations.FixedTimeEquals(
                Convert.FromHexString(suppliedTokenHash),
                Convert.FromHexString(configuredTokenHash)))
        {
            ModelState.AddModelError(nameof(model.Token), "The recovery token is invalid.");
            return View("~/Views/Home/RecoverAdmin.cshtml", model);
        }

        var username = model.Username.Trim().ToLowerInvariant();
        if (await _context.Staff.AnyAsync(staff => staff.Username.ToLower() == username))
        {
            ModelState.AddModelError(nameof(model.Username), "That username already belongs to a staff account.");
            return View("~/Views/Home/RecoverAdmin.cshtml", model);
        }

        await using var transaction = await _context.Database.BeginTransactionAsync();
        if (await _context.AdminRecoveryRecords.AnyAsync(record => record.TokenHash == configuredTokenHash))
        {
            return NotFound();
        }

        var now = DateTime.UtcNow;
        var admin = new Staff
        {
            Username = username,
            Email = username,
            FullName = model.FullName.Trim(),
            Role = "Admin",
            PasswordHash = _passwordHasher.HashPassword(new Staff(), model.Password),
            CreatedAt = now,
            UpdatedAt = now
        };
        _context.Staff.Add(admin);
        _context.AdminRecoveryRecords.Add(new AdminRecoveryRecord
        {
            TokenHash = configuredTokenHash,
            UsedAtUtc = now,
            CreatedStaff = admin
        });

        try
        {
            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqliteException { SqliteErrorCode: 19 })
        {
            await transaction.RollbackAsync();
            ModelState.AddModelError(string.Empty, "The recovery token has already been used or the username is already registered.");
            return View("~/Views/Home/RecoverAdmin.cshtml", model);
        }

        TempData["AdminRecoverySuccess"] = "Administrator account created. Sign in with the username and password you just set.";
        return RedirectToAction(nameof(Login));
    }

    [HttpPost("/login")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Login(string? username, string? password)
    {
        if (string.IsNullOrWhiteSpace(username))
        {
            ModelState.AddModelError(string.Empty, "Enter your username, member number, or email.");
            return View("~/Views/Home/Login.cshtml");
        }

        username = username.Trim();
        var staffMember = await _context.Staff
            .FirstOrDefaultAsync(s => s.Username.ToLower() == username.ToLower());

        if (staffMember != null && staffMember.Role is "Admin" or "FrontDesk" or "Staff")
        {
            if (string.IsNullOrEmpty(password))
            {
                ModelState.AddModelError(string.Empty, "Enter your staff password.");
                return View("~/Views/Home/Login.cshtml");
            }

            var result = _passwordHasher.VerifyHashedPassword(staffMember, staffMember.PasswordHash, password);
            var isLegacyPassword = result == PasswordVerificationResult.Failed &&
                                   string.Equals(staffMember.PasswordHash, password, StringComparison.Ordinal);
            if (result == PasswordVerificationResult.Failed && !isLegacyPassword)
            {
                ModelState.AddModelError(string.Empty, "Invalid username or password.");
                return View("~/Views/Home/Login.cshtml");
            }

            if (isLegacyPassword || result == PasswordVerificationResult.SuccessRehashNeeded)
            {
                staffMember.PasswordHash = _passwordHasher.HashPassword(staffMember, password);
                staffMember.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync();
            }

            HttpContext.Session.Clear();
            HttpContext.Session.SetInt32("StaffId", staffMember.Id);
            HttpContext.Session.SetString("StaffName", staffMember.FullName);
            HttpContext.Session.SetString("StaffRole", staffMember.Role);

            return staffMember.Role == "Admin"
                ? Redirect("/overview")
                : Redirect("/dashboard");
        }

        var normalizedIdentifier = username.Trim();
        var normalizedMemberNumber = normalizedIdentifier.ToUpper();
        var normalizedEmail = normalizedIdentifier.ToLower();
        var member = await _context.Members
            .FirstOrDefaultAsync(m => m.MemberNumber == normalizedMemberNumber || m.Email.ToLower() == normalizedEmail);

        if (member != null &&
            !string.IsNullOrEmpty(password) &&
            !string.IsNullOrEmpty(member.PasswordHash) &&
            _memberPasswordHasher.VerifyHashedPassword(member, member.PasswordHash, password) != PasswordVerificationResult.Failed)
        {
            HttpContext.Session.Clear();
            HttpContext.Session.SetString("MemberNumber", member.MemberNumber);
            return Redirect("/account");
        }

        ModelState.AddModelError(string.Empty, "Invalid username or password.");
        return View("~/Views/Home/Login.cshtml");
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public IActionResult Logout()
    {
        HttpContext.Session.Clear();
        return RedirectToAction(nameof(Login));
    }

    public IActionResult Privacy()
    {
        return View();
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }

    private string? GetConfiguredAdminRecoveryToken()
    {
        var token = _configuration["ADMIN_RECOVERY_TOKEN"];
        return token is { Length: 64 } && token.All(Uri.IsHexDigit) ? token : null;
    }

    private async Task<bool> IsAdminRecoveryTokenUsedAsync(string token)
    {
        var tokenHash = HashAdminRecoveryToken(token);
        return await _context.AdminRecoveryRecords.AnyAsync(record => record.TokenHash == tokenHash);
    }

    private static string HashAdminRecoveryToken(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token.ToLowerInvariant())));

    private (string Email, string Token) CreatePasswordReset(int? staffId, int? memberId, string email, DateTime now)
    {
        var token = Microsoft.AspNetCore.WebUtilities.WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
        _context.PasswordResetRecords.Add(new PasswordResetRecord
        {
            TokenHash = HashPasswordResetToken(token),
            CreatedAtUtc = now,
            ExpiresAtUtc = now.AddMinutes(30),
            StaffId = staffId,
            MemberId = memberId
        });
        return (email, token);
    }

    private async Task InvalidatePendingPasswordResetsAsync(int? staffId, int? memberId, DateTime now)
    {
        var records = _context.PasswordResetRecords.Where(record => record.UsedAtUtc == null);
        records = staffId.HasValue
            ? records.Where(record => record.StaffId == staffId.Value)
            : records.Where(record => record.MemberId == memberId);
        await records.ExecuteUpdateAsync(updates => updates.SetProperty(record => record.UsedAtUtc, now));
    }

    private Task<bool> HasRecentPasswordResetAsync(int? staffId, int? memberId, DateTime cutoffUtc)
    {
        var records = _context.PasswordResetRecords.AsQueryable();
        records = staffId.HasValue
            ? records.Where(record => record.StaffId == staffId.Value)
            : records.Where(record => record.MemberId == memberId);
        return records.AnyAsync(record => record.CreatedAtUtc > cutoffUtc);
    }

    private Task<PasswordResetRecord?> FindValidPasswordResetAsync(string token)
    {
        var tokenHash = HashPasswordResetToken(token);
        return _context.PasswordResetRecords
            .Include(record => record.Staff)
            .Include(record => record.Member)
            .AsNoTracking()
            .FirstOrDefaultAsync(record =>
                record.TokenHash == tokenHash &&
                record.UsedAtUtc == null &&
                record.ExpiresAtUtc > DateTime.UtcNow);
    }

    private Uri GetPasswordRecoveryBaseUrl()
    {
        var configuredUrl = _configuration["APP_PUBLIC_URL"];
        if (!Uri.TryCreate(configuredUrl, UriKind.Absolute, out var publicUrl) ||
            publicUrl.Scheme != Uri.UriSchemeHttps &&
            !(_environment.IsDevelopment() && publicUrl.Scheme == Uri.UriSchemeHttp && publicUrl.IsLoopback))
        {
            throw new InvalidOperationException("APP_PUBLIC_URL must be an absolute HTTPS URL for password recovery.");
        }

        return new Uri(publicUrl.GetLeftPart(UriPartial.Authority));
    }

    private static string HashPasswordResetToken(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    private static bool IsEmailDeliveryException(Exception exception) =>
        exception is SmtpCommandException or SmtpProtocolException or
            MailKit.ServiceNotConnectedException or MailKit.ServiceNotAuthenticatedException or
            SocketException or AuthenticationException or IOException or InvalidOperationException;
}
