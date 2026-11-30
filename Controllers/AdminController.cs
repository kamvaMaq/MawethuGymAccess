using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using System.ComponentModel.DataAnnotations;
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

        [HttpGet("/overview", Name = "AdminDashboard")]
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
        public async Task<IActionResult> AddStaff(string username, string email, string fullName, string role, string password)
        {
            if (!IsAdminAuthenticated()) return RedirectToAction("Login", "Home");

            if (string.IsNullOrWhiteSpace(username) || username.Length > 50 ||
                string.IsNullOrWhiteSpace(email) || email.Length > 254 ||
                !new EmailAddressAttribute().IsValid(email) ||
                string.IsNullOrWhiteSpace(fullName) || fullName.Length > 100 ||
                string.IsNullOrEmpty(password) || password.Length < 12 ||
                role is not ("Admin" or "FrontDesk" or "Staff"))
            {
                TempData["Error"] = "Provide a name, username, recovery email, password of at least 12 characters, and valid role.";
                return RedirectToAction(nameof(Dashboard));
            }

            username = username.Trim();
            username = username.ToLowerInvariant();
            email = email.Trim().ToLowerInvariant();
            if (await _context.Staff.AnyAsync(s =>
                    s.Username.ToLower() == username ||
                    s.Email != null && s.Email.ToLower() == username))
            {
                TempData["Error"] = "That username is already in use.";
                return RedirectToAction(nameof(Dashboard));
            }
            if (await _context.Staff.AnyAsync(s =>
                    s.Username.ToLower() == email ||
                    s.Email != null && s.Email.ToLower() == email))
            {
                TempData["Error"] = "That email address is already assigned to a staff account.";
                return RedirectToAction(nameof(Dashboard));
            }

            var staff = new Staff
            {
                Username = username,
                Email = email,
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
        public async Task<IActionResult> UpdateStaffEmail(int id, string email)
        {
            if (!IsAdminAuthenticated()) return RedirectToAction("Login", "Home");

            email = email?.Trim().ToLowerInvariant() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(email) || email.Length > 254 ||
                !new EmailAddressAttribute().IsValid(email))
            {
                TempData["Error"] = "Enter a valid email address.";
                return RedirectToAction(nameof(Dashboard));
            }

            var staff = await _context.Staff.FindAsync(id);
            if (staff == null) return NotFound();
            if (await _context.Staff.AnyAsync(account =>
                    account.Id != id &&
                    (account.Username.ToLower() == email ||
                     account.Email != null && account.Email.ToLower() == email)))
            {
                TempData["Error"] = "That email address is already assigned to another staff account.";
                return RedirectToAction(nameof(Dashboard));
            }

            staff.Email = email;
            staff.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            TempData["Success"] = "Staff recovery email updated.";
            return RedirectToAction(nameof(Dashboard));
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

    }
}