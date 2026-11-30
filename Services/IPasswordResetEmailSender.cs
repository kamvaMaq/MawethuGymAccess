namespace MawethuGym.Web.Services;

public interface IPasswordResetEmailSender
{
    Task SendAsync(string recipient, string resetLink, CancellationToken cancellationToken = default);
}
