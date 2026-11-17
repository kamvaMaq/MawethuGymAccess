using System.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using MawethuGym.Web.Models;
using MawethuGym.Web.Data;
using MawethuGym.Web.ViewModels;

namespace MawethuGym.Web.Controllers;

public class HomeController : Controller
{
    private readonly ApplicationDbContext _context;
    private readonly PasswordHasher<Staff> _passwordHasher = new();
    private readonly IConfiguration _configuration;

    public HomeController(ApplicationDbContext context, IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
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

        if (member != null)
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
}
