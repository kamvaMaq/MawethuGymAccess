using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MawethuGym.Web.Data;
using MawethuGym.Web.Models;
using MawethuGym.Web.ViewModels;

namespace MawethuGym.Web.Controllers;

public class MemberController : Controller
{
    private readonly ApplicationDbContext _context;

    public MemberController(ApplicationDbContext context)
    {
        _context = context;
    }

    [HttpGet("/account", Name = "MemberAccount")]
    public async Task<IActionResult> Portal()
    {
        var memberNumber = HttpContext.Session.GetString("MemberNumber");
        if (string.IsNullOrWhiteSpace(memberNumber))
        {
            return RedirectToAction("Login", "Home");
        }

        var member = await _context.Members
            .FirstOrDefaultAsync(m => m.MemberNumber == memberNumber);
        if (member == null)
        {
            HttpContext.Session.Clear();
            return RedirectToAction("Login", "Home");
        }

        var totalVisits = await _context.CheckIns.CountAsync(c => c.MemberId == member.Id);
        var recentCheckIns = await _context.CheckIns
            .Where(c => c.MemberId == member.Id)
            .OrderByDescending(c => c.Timestamp)
            .Take(10)
            .ToListAsync();
        var daysRemaining = Math.Max(0, (member.ExpiryDate.Date - DateTime.UtcNow.Date).Days);

        return View("~/Views/Member/Portal.cshtml", new MemberPortalViewModel
        {
            Member = member,
            RecentCheckIns = recentCheckIns,
            TotalVisits = totalVisits,
            DaysRemaining = daysRemaining,
            HasActiveAccess = member.ExpiryDate.Date >= DateTime.UtcNow.Date
        });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> UpdateWeightGoal(double currentWeight, double weightGoal)
    {
        var memberNumber = HttpContext.Session.GetString("MemberNumber");
        if (string.IsNullOrWhiteSpace(memberNumber))
        {
            return RedirectToAction("Login", "Home");
        }
        if (currentWeight <= 0 || weightGoal <= 0)
        {
            TempData["Error"] = "Weight values must be greater than zero.";
            return RedirectToAction(nameof(Portal));
        }

        var member = await _context.Members.FirstOrDefaultAsync(m => m.MemberNumber == memberNumber);
        if (member == null)
        {
            HttpContext.Session.Clear();
            return RedirectToAction("Login", "Home");
        }
        member.CurrentWeightKg = currentWeight;
        member.WeightGoalKg = weightGoal;
        await _context.SaveChangesAsync();
        TempData["Success"] = "Your weight goals were updated.";
        return RedirectToAction(nameof(Portal));
    }
}
