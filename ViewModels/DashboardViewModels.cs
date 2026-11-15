using MawethuGym.Web.Models;

namespace MawethuGym.Web.ViewModels;

public class AdminDashboardViewModel
{
    public IReadOnlyList<Staff> StaffMembers { get; init; } = [];
    public IReadOnlyList<Member> Members { get; init; } = [];
    public IReadOnlyList<Payment> Payments { get; init; } = [];
    public IReadOnlyList<MonthlyRevenueViewModel> MonthlyRevenue { get; init; } = [];
    public IReadOnlyList<PlanDistributionViewModel> PlanDistribution { get; init; } = [];
    public IReadOnlySet<int> StaffMemberIdsWithAuditRecords { get; init; } = new HashSet<int>();
    public int ActiveMembers { get; init; }
    public decimal PaymentsCollected { get; init; }
}

public class MonthlyRevenueViewModel
{
    public required string Month { get; init; }
    public decimal Revenue { get; init; }
}

public class PlanDistributionViewModel
{
    public required string Plan { get; init; }
    public int Members { get; init; }
}

public class StaffDashboardViewModel
{
    public IReadOnlyList<Member> Members { get; init; } = [];
    public IReadOnlyList<CheckIn> TodayCheckIns { get; init; } = [];
}

public class MemberPortalViewModel
{
    public required Member Member { get; init; }
    public required IReadOnlyList<CheckIn> RecentCheckIns { get; init; }
    public int TotalVisits { get; init; }
    public int DaysRemaining { get; init; }
    public bool HasActiveAccess { get; init; }
}
