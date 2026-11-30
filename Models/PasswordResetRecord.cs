namespace MawethuGym.Web.Models;

public class PasswordResetRecord
{
    public int Id { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? UsedAtUtc { get; set; }
    public int? StaffId { get; set; }
    public Staff? Staff { get; set; }
    public int? MemberId { get; set; }
    public Member? Member { get; set; }
}
