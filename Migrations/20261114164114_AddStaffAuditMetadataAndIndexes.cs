using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MawethuGym.Web.Migrations;

/// <inheritdoc />
public partial class _20261114164114_AddStaffAuditMetadataAndIndexes : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "CreatedAt",
            table: "Staff",
            type: "TEXT",
            nullable: true);

        migrationBuilder.AddColumn<DateTime>(
            name: "UpdatedAt",
            table: "Staff",
            type: "TEXT",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_Staff_Username",
            table: "Staff",
            column: "Username",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "IX_Members_Email",
            table: "Members",
            column: "Email");

        migrationBuilder.CreateIndex(
            name: "IX_Members_MemberNumber",
            table: "Members",
            column: "MemberNumber",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_Staff_Username",
            table: "Staff");

        migrationBuilder.DropIndex(
            name: "IX_Members_Email",
            table: "Members");

        migrationBuilder.DropIndex(
            name: "IX_Members_MemberNumber",
            table: "Members");

        migrationBuilder.DropColumn(
            name: "CreatedAt",
            table: "Staff");

        migrationBuilder.DropColumn(
            name: "UpdatedAt",
            table: "Staff");
    }
}
