using Microsoft.EntityFrameworkCore;
using MawethuGym.Web.Models; // <-- Required to reference your separate models

namespace MawethuGym.Web.Data
{
    public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options) { }

        public DbSet<Member> Members { get; set; }
        public DbSet<Staff> Staff { get; set; }
        public DbSet<Payment> Payments { get; set; }
        public DbSet<CheckIn> CheckIns { get; set; }
        public DbSet<BiometricConsentRecord> BiometricConsentRecords { get; set; }
        public DbSet<AdminRecoveryRecord> AdminRecoveryRecords { get; set; }
        public DbSet<PasswordResetRecord> PasswordResetRecords { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            modelBuilder.Entity<Staff>()
                .HasIndex(staff => staff.Username)
                .IsUnique();
            modelBuilder.Entity<Staff>()
                .HasIndex(staff => staff.Email)
                .IsUnique();
            modelBuilder.Entity<Member>()
                .HasIndex(member => member.MemberNumber)
                .IsUnique();
            modelBuilder.Entity<Member>()
                .HasIndex(member => member.Email);
            modelBuilder.Entity<BiometricConsentRecord>()
                .HasIndex(record => new { record.MemberId, record.Id });
            modelBuilder.Entity<BiometricConsentRecord>()
                .Property(record => record.NoticeVersion)
                .HasMaxLength(40);
            modelBuilder.Entity<BiometricConsentRecord>()
                .HasOne(record => record.Member)
                .WithMany()
                .HasForeignKey(record => record.MemberId)
                .OnDelete(DeleteBehavior.Cascade);
            modelBuilder.Entity<BiometricConsentRecord>()
                .HasOne(record => record.RecordedByStaff)
                .WithMany()
                .HasForeignKey(record => record.RecordedByStaffId)
                .OnDelete(DeleteBehavior.SetNull);
            modelBuilder.Entity<AdminRecoveryRecord>()
                .HasIndex(record => record.TokenHash)
                .IsUnique();
            modelBuilder.Entity<AdminRecoveryRecord>()
                .Property(record => record.TokenHash)
                .HasMaxLength(64);
            modelBuilder.Entity<AdminRecoveryRecord>()
                .HasOne(record => record.CreatedStaff)
                .WithMany()
                .HasForeignKey(record => record.CreatedStaffId)
                .OnDelete(DeleteBehavior.SetNull);
            modelBuilder.Entity<PasswordResetRecord>()
                .HasIndex(record => record.TokenHash)
                .IsUnique();
            modelBuilder.Entity<PasswordResetRecord>()
                .Property(record => record.TokenHash)
                .HasMaxLength(64);
            modelBuilder.Entity<PasswordResetRecord>()
                .HasOne(record => record.Staff)
                .WithMany()
                .HasForeignKey(record => record.StaffId)
                .OnDelete(DeleteBehavior.Cascade);
            modelBuilder.Entity<PasswordResetRecord>()
                .HasOne(record => record.Member)
                .WithMany()
                .HasForeignKey(record => record.MemberId)
                .OnDelete(DeleteBehavior.Cascade);
        }
    }
}