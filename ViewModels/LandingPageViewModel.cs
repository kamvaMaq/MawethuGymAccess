namespace MawethuGym.Web.ViewModels;

public class LandingPageViewModel
{
    public required string LocationUrl { get; init; }
    public required IReadOnlyList<MembershipPriceViewModel> Plans { get; init; }
}

public class MembershipPriceViewModel
{
    public required string Name { get; init; }
    public required string Price { get; init; }
    public required string Description { get; init; }
    public bool Featured { get; init; }
}
