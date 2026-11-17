using System.ComponentModel.DataAnnotations;

namespace MawethuGym.Web.Models;

public class AdminRecoveryRecord
{
    public int Id { get; set; }

    [Required, StringLength(64)]
    public string TokenHash { get; set; } = string.Empty;

    public DateTime UsedAtUtc { get; set; }
    public int? CreatedStaffId { get; set; }
    public Staff? CreatedStaff { get; set; }
}
