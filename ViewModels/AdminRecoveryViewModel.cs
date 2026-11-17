using System.ComponentModel.DataAnnotations;

namespace MawethuGym.Web.ViewModels;

public class AdminRecoveryViewModel
{
    [Required, StringLength(100)]
    public string FullName { get; set; } = string.Empty;

    [Required, EmailAddress, StringLength(50)]
    public string Username { get; set; } = string.Empty;

    [Required, RegularExpression("^[0-9a-fA-F]{64}$")]
    public string Token { get; set; } = string.Empty;

    [Required, StringLength(128, MinimumLength = 12)]
    public string Password { get; set; } = string.Empty;

    [Required, Compare(nameof(Password))]
    public string ConfirmPassword { get; set; } = string.Empty;
}
