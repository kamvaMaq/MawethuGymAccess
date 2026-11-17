using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MawethuGym.Web.Migrations
{
    /// <inheritdoc />
    public partial class AddAdminRecoveryRecords : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AdminRecoveryRecords",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    TokenHash = table.Column<string>(type: "TEXT", maxLength: 64, nullable: false),
                    UsedAtUtc = table.Column<DateTime>(type: "TEXT", nullable: false),
                    CreatedStaffId = table.Column<int>(type: "INTEGER", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AdminRecoveryRecords", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AdminRecoveryRecords_Staff_CreatedStaffId",
                        column: x => x.CreatedStaffId,
                        principalTable: "Staff",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AdminRecoveryRecords_CreatedStaffId",
                table: "AdminRecoveryRecords",
                column: "CreatedStaffId");

            migrationBuilder.CreateIndex(
                name: "IX_AdminRecoveryRecords_TokenHash",
                table: "AdminRecoveryRecords",
                column: "TokenHash",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AdminRecoveryRecords");
        }
    }
}
