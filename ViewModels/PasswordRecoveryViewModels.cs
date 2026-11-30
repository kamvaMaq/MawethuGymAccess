using System.ComponentModel.DataAnnotations;

namespace MawethuGym.Web.ViewModels;

public class ForgotPasswordViewModel
{
    [Required, EmailAddress, StringLength(254)]
    [Display(Name = "Email address")]
    public string Email { get; set; } = string.Empty;
}

public class ResetPasswordViewModel
{
    [Required, StringLength(128)]
    public string Token { get; set; } = string.Empty;

    [Required, MinLength(12), MaxLength(128)]
    [DataType(DataType.Password)]
    [Display(Name = "New password")]
    public string Password { get; set; } = string.Empty;

    [Required, Compare(nameof(Password))]
    [DataType(DataType.Password)]
    [Display(Name = "Confirm new password")]
    public string ConfirmPassword { get; set; } = string.Empty;
}
