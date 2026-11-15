using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MawethuGym.Web.Migrations;

/// <inheritdoc />
public partial class _20261114165136_RenamePaymentTimestampToPaymentDate : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.RenameColumn(
            name: "Timestamp",
            table: "Payments",
            newName: "PaymentDate");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.RenameColumn(
            name: "PaymentDate",
            table: "Payments",
            newName: "Timestamp");
    }
}
