using System.Security.Cryptography;
using api.Data.Entities;
using api.Data.Enums;
using api.Options;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace api.Data.Seeding;

public sealed class SuperAdminSeedInitializer(
    SchoolEventsDbContext dbContext,
    IPasswordHasher<User> passwordHasher,
    IOptions<SuperAdminSeedOptions> superAdminSeedOptions,
    TimeProvider timeProvider,
    ILogger<SuperAdminSeedInitializer> logger)
{
    private readonly SchoolEventsDbContext _dbContext = dbContext;
    private readonly IPasswordHasher<User> _passwordHasher = passwordHasher;
    private readonly SuperAdminSeedOptions _superAdminSeedOptions = superAdminSeedOptions.Value;
    private readonly TimeProvider _timeProvider = timeProvider;
    private readonly ILogger<SuperAdminSeedInitializer> _logger = logger;

    public async Task InitializeAsync(CancellationToken cancellationToken = default)
    {
        await NormalizeLegacyAdminRolesAsync(cancellationToken);

        var superAdminCount = await _dbContext.Users.CountAsync(
            user => user.Role == UserRole.SuperAdmin,
            cancellationToken);

        if (superAdminCount > 1)
        {
            throw new InvalidOperationException("More than one SuperAdmin account exists. Refusing to continue.");
        }

        if (superAdminCount == 1)
        {
            return;
        }

        var email = NormalizeEmail(_superAdminSeedOptions.Email);
        var displayName = _superAdminSeedOptions.DisplayName.Trim();
        var password = ResolveSeedPassword();
        var now = _timeProvider.GetUtcNow();

        var user = await _dbContext.Users
            .Include(existingUser => existingUser.Identities)
            .SingleOrDefaultAsync(existingUser => existingUser.Email == email, cancellationToken);

        if (user is null)
        {
            user = new User
            {
                Id = Guid.NewGuid(),
                Email = email,
                DisplayName = displayName,
                Role = UserRole.SuperAdmin,
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            };

            var localIdentity = CreateLocalIdentity(user, password, now);
            user.Identities.Add(localIdentity);
            _dbContext.Users.Add(user);
        }
        else
        {
            user.DisplayName = displayName;
            user.Role = UserRole.SuperAdmin;
            user.UpdatedAtUtc = now;

            var localIdentity = user.Identities.SingleOrDefault(identity => identity.Provider == IdentityProvider.Local);
            if (localIdentity is null)
            {
                user.Identities.Add(CreateLocalIdentity(user, password, now));
            }
            else
            {
                localIdentity.PasswordHash = _passwordHasher.HashPassword(user, password);
                localIdentity.LastSignInAtUtc = now;
            }
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task NormalizeLegacyAdminRolesAsync(CancellationToken cancellationToken)
    {
        await _dbContext.Database.ExecuteSqlRawAsync(
            """UPDATE users SET "Role" = 'Organizer' WHERE "Role" = 'Admin'""",
            cancellationToken);
    }

    private string ResolveSeedPassword()
    {
        if (!string.IsNullOrWhiteSpace(_superAdminSeedOptions.Password))
        {
            return _superAdminSeedOptions.Password.Trim();
        }

        var generatedPassword = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));
        _logger.LogWarning(
            "Authentication:SuperAdminSeed:Password was not configured. Generated one-time SuperAdmin password: {Password}",
            generatedPassword);

        return generatedPassword;
    }

    private UserIdentity CreateLocalIdentity(User user, string password, DateTimeOffset now)
    {
        return new UserIdentity
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            Provider = IdentityProvider.Local,
            PasswordHash = _passwordHasher.HashPassword(user, password),
            LinkedAtUtc = now,
            LastSignInAtUtc = now
        };
    }

    private static string NormalizeEmail(string email)
    {
        return email.Trim().ToLowerInvariant();
    }
}
