namespace MawethuGym.Web.Models;

public class BiometricConsentRecord
{
    public int Id { get; set; }
    public int MemberId { get; set; }
    public int? RecordedByStaffId { get; set; }
    public bool ConsentGiven { get; set; }
    public DateTime RecordedAtUtc { get; set; }
    public string NoticeVersion { get; set; } = string.Empty;
    public Member Member { get; set; } = null!;
    public Staff? RecordedByStaff { get; set; }
}
