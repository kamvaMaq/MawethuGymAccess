using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using MawethuGym.Web.Data;
using MawethuGym.Web.Models;
using MawethuGym.Web.ViewModels;

namespace MawethuGym.Web.Controllers
{
    public class AdminController : Controller
    {
        private readonly ApplicationDbContext _context;
        private readonly PasswordHasher<Staff> _passwordHasher = new();

        public AdminController(ApplicationDbContext context)
        {
            _context = context;
        }

        private bool IsAdminAuthenticated() =>
            HttpContext.Session.GetString("StaffRole") == "Admin" &&
            HttpContext.Session.GetInt32("StaffId").HasValue;

        // GET: /Admin/Dashboard
        public async Task<IActionResult> Dashboard()
        {
            if (!IsAdminAuthenticated()) return RedirectToAction("Login", "Home");

            var today = DateTime.UtcNow.Date;
            var staffMembers = await _context.Staff.OrderBy(staff => staff.Username).ToListAsync();
            var payments = await _context.Payments
                .Include(p => p.Member)
                .Include(p => p.Staff)
                .OrderByDescending(p => p.PaymentDate)
                .ToListAsync();
            var members = await _context.Members
                .Include(m => m.RegisteredByStaff)
                .OrderByDescending(m => m.Id)
                .ToListAsync();

            var monthStart = new DateTime(today.Year, today.Month, 1).AddMonths(-5);
            var revenueByMonth = payments
                .Where(payment => payment.PaymentDate >= monthStart)
                .GroupBy(payment => new DateTime(payment.PaymentDate.Year, payment.PaymentDate.Month, 1))
                .ToDictionary(group => group.Key, group => group.Sum(payment => payment.Amount));

            var model = new AdminDashboardViewModel
            {
                StaffMembers = staffMembers,
                Members = members,
                Payments = payments,
                ActiveMembers = members.Count(member => member.ExpiryDate.Date >= today),
                PaymentsCollected = payments.Sum(payment => payment.Amount),
                StaffMemberIdsWithAuditRecords = members
                    .Where(member => member.RegisteredByStaffId.HasValue)
                    .Select(member => member.RegisteredByStaffId!.Value)
                    .Concat(payments.Select(payment => payment.StaffId))
                    .ToHashSet(),
                MonthlyRevenue = Enumerable.Range(0, 6)
                    .Select(offset => monthStart.AddMonths(offset))
                    .Select(month => new MonthlyRevenueViewModel
                    {
                        Month = month.ToString("MMM"),
                        Revenue = revenueByMonth.TryGetValue(month, out var revenue) ? revenue : 0
                    })
                    .ToList(),
                PlanDistribution = members
                    .GroupBy(member => member.PlanType)
                    .OrderBy(group => group.Key)
                    .Select(group => new PlanDistributionViewModel
                    {
                        Plan = group.Key,
                        Members = group.Count()
                    })
                    .ToList()
            };

            return View("~/Views/Admin/Dashboard.cshtml", model);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> AddStaff(string username, string fullName, string role, string password)
        {
            if (!IsAdminAuthenticated()) return RedirectToAction("Login", "Home");

            if (string.IsNullOrWhiteSpace(username) || username.Length > 50 ||
                string.IsNullOrWhiteSpace(fullName) || fullName.Length > 100 ||
                string.IsNullOrEmpty(password) || password.Length < 8 ||
                role is not ("Admin" or "FrontDesk" or "Staff"))
            {
                TempData["Error"] = "Provide a name, username, password, and valid role.";
                return RedirectToAction(nameof(Dashboard));
            }

            username = username.Trim();
            username = username.ToLowerInvariant();
            if (await _context.Staff.AnyAsync(s => s.Username.ToLower() == username))
            {
                TempData["Error"] = "That username is already in use.";
                return RedirectToAction(nameof(Dashboard));
            }

            var staff = new Staff
            {
                Username = username,
                FullName = fullName.Trim(),
                Role = role,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            staff.PasswordHash = _passwordHasher.HashPassword(staff, password);
            _context.Staff.Add(staff);
            await _context.SaveChangesAsync();
            TempData["Success"] = "Staff account created.";
            return RedirectToAction("Dashboard");
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> DeleteStaff(int id)
        {
            if (!IsAdminAuthenticated()) return RedirectToAction("Login", "Home");

            if (HttpContext.Session.GetInt32("StaffId") == id)
            {
                TempData["Error"] = "You cannot delete the account currently in use.";
                return RedirectToAction(nameof(Dashboard));
            }

            var staff = await _context.Staff.FindAsync(id);
            if (staff == null)
            {
                return NotFound();
            }

            if (await _context.Members.AnyAsync(m => m.RegisteredByStaffId == id) ||
                await _context.Payments.AnyAsync(p => p.StaffId == id))
            {
                TempData["Error"] = "This account has audit records and cannot be deleted.";
                return RedirectToAction(nameof(Dashboard));
            }

            _context.Staff.Remove(staff);
            await _context.SaveChangesAsync();
            TempData["Success"] = "Staff account removed.";
            return RedirectToAction("Dashboard");
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> AddMember(string fullName, string memberNumber, string email, string phone, string planType)
        {
            if (!IsAdminAuthenticated()) return RedirectToAction("Login", "Home");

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
            var member = new Member
            {
                FullName = fullName.Trim(),
                MemberNumber = memberNumber,
                Email = email,
                Phone = phone?.Trim() ?? string.Empty,
                PlanType = planType,
                ExpiryDate = ExpiryForPlan(DateTime.UtcNow, planType),
                RegisteredByStaffId = staffId
            };
            _context.Members.Add(member);
            await _context.SaveChangesAsync();
            TempData["Success"] = $"Member {member.MemberNumber} registered.";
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
    }
}