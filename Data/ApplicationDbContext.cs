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

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            modelBuilder.Entity<Staff>()
                .HasIndex(staff => staff.Username)
                .IsUnique();
            modelBuilder.Entity<Member>()
                .HasIndex(member => member.MemberNumber)
                .IsUnique();
            modelBuilder.Entity<Member>()
                .HasIndex(member => member.Email);
        }
    }
}