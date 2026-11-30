using System.ComponentModel.DataAnnotations;

namespace MawethuGym.Web.Models;

public class Staff
    {
        public int Id { get; set; }
        [Required, StringLength(50)]
        public string Username { get; set; } = string.Empty;
        [Required, StringLength(100)]
        public string FullName { get; set; } = string.Empty;
        [EmailAddress, StringLength(254)]
        public string? Email { get; set; }
        [Required, StringLength(20)]
        public string Role { get; set; } = "FrontDesk";
        [Required]
        public string PasswordHash { get; set; } = string.Empty;
        public DateTime? CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; } = DateTime.UtcNow;
}