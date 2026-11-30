using MailKit.Net.Smtp;
using MailKit.Security;
using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Configuration;
using MimeKit;

namespace MawethuGym.Web.Services;

public sealed class SmtpPasswordResetEmailSender(IConfiguration configuration) : IPasswordResetEmailSender
{
    public async Task SendAsync(string recipient, string resetLink, CancellationToken cancellationToken = default)
    {
        var host = RequiredSetting("EMAIL_SMTP_HOST");
        var portText = RequiredSetting("EMAIL_SMTP_PORT");
        var fromAddress = RequiredSetting("EMAIL_FROM_ADDRESS");
        var configuredFromName = configuration["EMAIL_FROM_NAME"];
        var fromName = string.IsNullOrWhiteSpace(configuredFromName) ? "Mawethu Gym" : configuredFromName.Trim();
        var username = configuration["EMAIL_SMTP_USERNAME"];
        var password = configuration["EMAIL_SMTP_PASSWORD"];

        if (!int.TryParse(portText, out var port) || port is < 1 or > 65535)
        {
            throw new InvalidOperationException("EMAIL_SMTP_PORT must be a valid TCP port.");
        }
        if (!new EmailAddressAttribute().IsValid(fromAddress))
        {
            throw new InvalidOperationException("EMAIL_FROM_ADDRESS must be a valid email address.");
        }

        if (string.IsNullOrWhiteSpace(username) != string.IsNullOrWhiteSpace(password))
        {
            throw new InvalidOperationException("Configure both EMAIL_SMTP_USERNAME and EMAIL_SMTP_PASSWORD, or neither.");
        }

        var secureSocketOptions = configuration["EMAIL_SMTP_SECURITY"] switch
        {
            "SslOnConnect" => SecureSocketOptions.SslOnConnect,
            "StartTls" or null or "" => SecureSocketOptions.StartTls,
            _ => throw new InvalidOperationException("EMAIL_SMTP_SECURITY must be StartTls or SslOnConnect.")
        };

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(fromName, fromAddress));
        message.To.Add(MailboxAddress.Parse(recipient));
        message.Subject = "Reset your Mawethu Gym Access password";
        message.Body = new BodyBuilder
        {
            TextBody = $"Use this secure link to set a new password. It expires in 30 minutes and can be used once:\n\n{resetLink}\n\nIf you did not request this, you can ignore this email.",
            HtmlBody = $"<p>Use this secure link to set a new password. It expires in 30 minutes and can be used once:</p><p><a href=\"{System.Net.WebUtility.HtmlEncode(resetLink)}\">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>"
        }.ToMessageBody();

        using var client = new SmtpClient();
        await client.ConnectAsync(host, port, secureSocketOptions, cancellationToken);
        if (!string.IsNullOrWhiteSpace(username) && !string.IsNullOrWhiteSpace(password))
        {
            await client.AuthenticateAsync(username, password, cancellationToken);
        }

        await client.SendAsync(message, cancellationToken);
        await client.DisconnectAsync(true, cancellationToken);
    }

    private string RequiredSetting(string key) =>
        !string.IsNullOrWhiteSpace(configuration[key])
            ? configuration[key]!.Trim()
            : throw new InvalidOperationException($"{key} is required to send password recovery emails.");
}
