using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Alveara.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddMfaRecoveryHandoffs : Migration
    {
        /// <summary>ALV-N033 brief section 8: rollback is refused while any account is in MFA recovery or any handoff is current
        /// (dropping them would silently re-enable a reset authenticator path or lose the recovery state). Counts only, no names.
        /// A test pins that this THROW number occurs exactly once in the migrations (MfaRecoveryMigrationTests).</summary>
        public const string DownRefusal = @"IF EXISTS (SELECT 1 FROM [UserAccounts] WHERE [MfaRecoveryRequired] = 1)
    OR EXISTS (SELECT 1 FROM [MfaRecoveryHandoffs] WHERE [CompletedAtUtc] IS NULL AND [VoidedAtUtc] IS NULL)
    THROW 51317, 'Rollback refused: accounts are in MFA recovery or a recovery handoff is current (code mfa_recovery_in_progress). Nothing was changed. Complete the recoveries, or restore the verified pre-upgrade backup to roll back.', 1;";

        public const string DownSql = @"SET XACT_ABORT ON;
" + DownRefusal;
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "MfaRecoveryRequired",
                table: "UserAccounts",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "MfaRecoveryHandoffs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserAccountId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CodeHash = table.Column<string>(type: "varchar(64)", unicode: false, maxLength: 64, nullable: false),
                    IssuedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    ExpiresAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    IssuedByUserAccountId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ReasonCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    VerificationMethod = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    FailedAttempts = table.Column<int>(type: "int", nullable: false),
                    VerifiedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    BoundSessionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    BindingExpiresAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    CompletedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    VoidedAtUtc = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    VoidReason = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MfaRecoveryHandoffs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_MfaRecoveryHandoffs_UserAccounts_IssuedByUserAccountId",
                        column: x => x.IssuedByUserAccountId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MfaRecoveryHandoffs_UserAccounts_UserAccountId",
                        column: x => x.UserAccountId,
                        principalTable: "UserAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_MfaRecoveryHandoffs_BoundSessionId",
                table: "MfaRecoveryHandoffs",
                column: "BoundSessionId");

            migrationBuilder.CreateIndex(
                name: "IX_MfaRecoveryHandoffs_IssuedByUserAccountId",
                table: "MfaRecoveryHandoffs",
                column: "IssuedByUserAccountId");

            migrationBuilder.CreateIndex(
                name: "UX_MfaRecoveryHandoffs_OneCurrent",
                table: "MfaRecoveryHandoffs",
                column: "UserAccountId",
                unique: true,
                filter: "[CompletedAtUtc] IS NULL AND [VoidedAtUtc] IS NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(DownSql);

            migrationBuilder.DropTable(
                name: "MfaRecoveryHandoffs");

            migrationBuilder.DropColumn(
                name: "MfaRecoveryRequired",
                table: "UserAccounts");
        }
    }
}
