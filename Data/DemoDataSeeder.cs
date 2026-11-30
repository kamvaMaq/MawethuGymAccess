using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using MawethuGym.Web.Models;

namespace MawethuGym.Web.Data;

public static class DemoDataSeeder
{
    public static async Task SeedDevelopmentDataAsync(ApplicationDbContext context, IConfiguration configuration)
    {
        var credentials = configuration.GetSection("DemoAccounts");
        var adminUsername = GetRequired(credentials, "AdminUsername");
        var adminPassword = GetRequired(credentials, "AdminPassword");
        var staffUsername = GetRequired(credentials, "StaffUsername");
        var staffPassword = GetRequired(credentials, "StaffPassword");
        var memberNumber = GetRequired(credentials, "MemberNumber");
        var memberPassword = GetRequired(credentials, "MemberPassword");
        var memberPasswordHasher = new PasswordHasher<Member>();

        var admin = await GetOrCreateStaffAsync(context, adminUsername, "Demo Administrator", "Admin", adminPassword);
        var staff = await GetOrCreateStaffAsync(context, staffUsername, "Demo Front Desk", "FrontDesk", staffPassword);

        var member = await context.Members.FirstOrDefaultAsync(m => m.MemberNumber == memberNumber);
        if (member == null)
        {
            if (await context.Members.AnyAsync(m => m.Email.ToLower() == "demo.member@mawethu.test"))
            {
                throw new InvalidOperationException("The configured demo member email is already assigned to another member.");
            }

            member = new Member
            {
                MemberNumber = memberNumber,
                FullName = "Demo Member",
                Email = "demo.member@mawethu.test",
                PlanType = "1 Month",
                ExpiryDate = DateTime.UtcNow.AddMonths(1),
                RegisteredByStaffId = admin.Id
            };
            member.PasswordHash = memberPasswordHasher.HashPassword(member, memberPassword);
            context.Members.Add(member);
            await context.SaveChangesAsync();
        }
        else if (string.IsNullOrEmpty(member.PasswordHash))
        {
            member.PasswordHash = memberPasswordHasher.HashPassword(member, memberPassword);
        }

        if (!await context.CheckIns.AnyAsync(checkIn => checkIn.MemberId == member.Id))
        {
            var now = DateTime.UtcNow;
            context.CheckIns.AddRange(
                new CheckIn { MemberId = member.Id, Timestamp = now.AddDays(-2), Method = "Manual" },
                new CheckIn { MemberId = member.Id, Timestamp = now.AddDays(-1), Method = "Manual" },
                new CheckIn { MemberId = member.Id, Timestamp = now, Method = "Manual" });
        }

        if (!await context.Payments.AnyAsync(payment => payment.MemberId == member.Id))
        {
            context.Payments.Add(new Payment
            {
                MemberId = member.Id,
                StaffId = staff.Id,
                Amount = 260,
                Method = "Card",
                PaymentDate = DateTime.UtcNow
            });
        }

        await context.SaveChangesAsync();
    }

    private static async Task<Staff> GetOrCreateStaffAsync(
        ApplicationDbContext context,
        string username,
        string fullName,
        string role,
        string password)
    {
        var normalizedUsername = username.ToLowerInvariant();
        var existing = await context.Staff.FirstOrDefaultAsync(s => s.Username.ToLower() == normalizedUsername);
        if (existing != null)
        {
            if (existing.Role != role)
            {
                throw new InvalidOperationException(
                    $"The configured demo username '{username}' is already assigned to another role.");
            }

            var passwordHasher = new PasswordHasher<Staff>();
            var verification = passwordHasher.VerifyHashedPassword(existing, existing.PasswordHash, password);
            if (verification == PasswordVerificationResult.Failed &&
                !string.Equals(existing.PasswordHash, password, StringComparison.Ordinal))
            {
                throw new InvalidOperationException(
                    $"The configured demo username '{username}' already exists with a different password.");
            }
            if (verification == PasswordVerificationResult.Failed ||
                verification == PasswordVerificationResult.SuccessRehashNeeded)
            {
                existing.PasswordHash = passwordHasher.HashPassword(existing, password);
                existing.UpdatedAt = DateTime.UtcNow;
                await context.SaveChangesAsync();
            }

            return existing;
        }

        var staff = new Staff
        {
            Username = username,
            FullName = fullName,
            Role = role
        };
        staff.PasswordHash = new PasswordHasher<Staff>().HashPassword(staff, password);
        context.Staff.Add(staff);
        await context.SaveChangesAsync();
        return staff;
    }

    private static string GetRequired(IConfigurationSection section, string key) =>
        section[key] ?? throw new InvalidOperationException($"Missing DemoAccounts:{key} development setting.");
}
