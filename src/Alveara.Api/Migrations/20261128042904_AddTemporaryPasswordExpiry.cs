using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <summary>
    /// ALV-N027 (U-047, Amendment A2): UserAccounts.TemporaryPasswordExpiresAtUtc (nullable). Backfill, deterministic on upgrade: an account still awaiting its
    /// first password change (MustChangePassword = 1) gets a 240-hour grace period from the migration time; every other account stays NULL. Down drops the column.
    /// </summary>
    public partial class AddTemporaryPasswordExpiry : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "TemporaryPasswordExpiresAtUtc",
                table: "UserAccounts",
                type: "datetimeoffset",
                nullable: true);
            migrationBuilder.Sql(
                "UPDATE [UserAccounts] SET [TemporaryPasswordExpiresAtUtc] = DATEADD(hour, 240, SYSUTCDATETIME()) WHERE [MustChangePassword] = 1;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "TemporaryPasswordExpiresAtUtc",
                table: "UserAccounts");
        }
    }
}
