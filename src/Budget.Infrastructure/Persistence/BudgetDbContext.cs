using Budget.Application;
using Budget.Domain;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Budget.Infrastructure;

public sealed class BudgetDbContext(DbContextOptions<BudgetDbContext> options, ICurrentUser currentUser)
    : DbContext(options), IUnitOfWork
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Cycle> Cycles => Set<Cycle>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<CycleCategory> CycleCategories => Set<CycleCategory>();
    public DbSet<Transaction> Transactions => Set<Transaction>();
    public DbSet<Subscription> Subscriptions => Set<Subscription>();
    public DbSet<Goal> Goals => Set<Goal>();
    public DbSet<GoalContribution> GoalContributions => Set<GoalContribution>();

    // A property, not the constructor parameter, so EF re-reads it per query instead of baking one user into the cached model.
    // Internal so UserRepository.DeleteAccountAsync can apply the same rule to the User row, which has no filter.
    internal Guid CurrentUserId => currentUser.Id;

    protected override void ConfigureConventions(ModelConfigurationBuilder configuration) =>
        configuration.Properties<decimal>().HavePrecision(18, 2);

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        EnforceTenant();
        try
        {
            return base.SaveChanges(acceptAllChangesOnSuccess);
        }
        catch (DbUpdateException e) when (IsUniqueViolation(e))
        {
            throw Conflict(e);
        }
    }

    public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        EnforceTenant();
        try
        {
            return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
        }
        catch (DbUpdateException e) when (IsUniqueViolation(e))
        {
            throw Conflict(e);
        }
    }

    // 2601 is a unique index, 2627 a unique constraint. Both mean a concurrent writer got there first.
    private static bool IsUniqueViolation(DbUpdateException e) => e.InnerException is SqlException { Number: 2601 or 2627 };

    // Application cannot see EF, so it gets its own exception. The rows that lost are dropped from the tracker:
    // otherwise the next save in this scope would try to insert them again.
    private ConflictException Conflict(DbUpdateException e)
    {
        ChangeTracker.Clear();
        return new ConflictException("conflict", "The row already exists.", e);
    }

    // The query filter covers reads. This covers writes: every tenant row that is inserted, updated or deleted
    // must belong to the current user, including rows attached by hand rather than loaded through the filter.
    private void EnforceTenant()
    {
        var entries = ChangeTracker.Entries()
            .Where(e => e.Entity is not User && e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted);

        foreach (var entry in entries)
        {
            var userId = entry.Property(nameof(Cycle.UserId));
            if (entry.State == EntityState.Added && (Guid)userId.CurrentValue! == Guid.Empty)
            {
                userId.CurrentValue = CurrentUserId;
            }

            if (CurrentUserId == Guid.Empty || (Guid)userId.CurrentValue! != CurrentUserId || (Guid)userId.OriginalValue! != CurrentUserId)
            {
                throw new InvalidOperationException($"{entry.Metadata.DisplayName()} does not belong to the current user.");
            }
        }
    }

    // The domain entities have no setters for identity fields and create their own Guid keys,
    // so every get-only property is mapped explicitly (EF writes the backing field) and no key is store-generated.
    // Foreign keys carry UserId, so the database itself refuses a row that points at another user's parent.
    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<User>(b =>
        {
            b.ToTable("User");
            b.Property(x => x.Id).ValueGeneratedNever();
            b.Property(x => x.ExternalId).HasMaxLength(ExternalIdentity.MaxLength);
            b.Property(x => x.DisplayName).HasMaxLength(100);
            b.Property(x => x.IsDemo);
            b.Property(x => x.TimeZone).HasMaxLength(64);
            b.Property(x => x.Currency).HasMaxLength(3);
            b.Property(x => x.CreatedAt);
            // The longest address SMTP allows. Nullable: Apple can withhold it, and rows from before Google sign-in have none.
            b.Property(x => x.Email).HasMaxLength(254);
            b.HasIndex(x => x.ExternalId).IsUnique();
        });

        model.Entity<Cycle>(b =>
        {
            b.ToTable("Cycle");
            b.HasQueryFilter(x => x.UserId == CurrentUserId);
            b.Property(x => x.Id).ValueGeneratedNever();
            b.Property(x => x.UserId);
            b.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            b.HasIndex(x => new { x.UserId, x.StartDate }).IsUnique();
        });

        model.Entity<Category>(b =>
        {
            b.ToTable("Category");
            b.HasQueryFilter(x => x.UserId == CurrentUserId);
            b.Property(x => x.Id).ValueGeneratedNever();
            b.Property(x => x.UserId);
            b.Property(x => x.Type);
            b.Property(x => x.CreatedAt);
            b.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<CycleCategory>(b =>
        {
            b.ToTable("CycleCategory");
            b.HasQueryFilter(x => x.UserId == CurrentUserId);
            b.Property(x => x.Id).ValueGeneratedNever();
            b.Property(x => x.UserId);
            b.Property(x => x.CycleId);
            b.Property(x => x.CategoryId);
            b.Property(x => x.Name).HasMaxLength(60);
            b.Property(x => x.Icon).HasMaxLength(40);
            b.Property(x => x.Colour).HasMaxLength(20);
            // No HasDefaultValue: with a store default of true, EF would skip sending false and the row would come
            // back true. The migration gives the column its default for rows written before it and by the old version.
            b.Property(x => x.SpreadEvenly);
            b.Property(x => x.AutoPay);
            b.HasOne<Cycle>().WithMany()
                .HasForeignKey(x => new { x.UserId, x.CycleId }).HasPrincipalKey(x => new { x.UserId, x.Id })
                .OnDelete(DeleteBehavior.Restrict);
            b.HasOne<Category>().WithMany()
                .HasForeignKey(x => new { x.UserId, x.CategoryId }).HasPrincipalKey(x => new { x.UserId, x.Id })
                .OnDelete(DeleteBehavior.Restrict);
        });

        model.Entity<Transaction>(b =>
        {
            b.ToTable("Transaction");
            b.HasQueryFilter(x => x.UserId == CurrentUserId);
            b.Property(x => x.Id).ValueGeneratedNever();
            b.Property(x => x.UserId);
            b.Property(x => x.CycleId);
            b.Property(x => x.ClientId);
            b.Property(x => x.CreatedAt);
            b.Property(x => x.Note).HasMaxLength(280);

            // One key does three jobs: the category must be in the transaction's cycle, a CycleCategory
            // with transactions cannot be removed, and the index serves "transactions for this cycle and category".
            b.HasOne<CycleCategory>().WithMany()
                .HasForeignKey(x => new { x.UserId, x.CycleId, x.CategoryId })
                .HasPrincipalKey(x => new { x.UserId, x.CycleId, x.CategoryId })
                .OnDelete(DeleteBehavior.Restrict);
            b.HasIndex(x => new { x.UserId, x.OccurredOn });
            b.HasIndex(x => new { x.UserId, x.ClientId }).IsUnique();
        });

        // Source, status and plan are stored as the codes in SubscriptionCodes, and the database refuses anything else,
        // so a row written by hand or by a billing adapter with a typo fails at the insert instead of at the next read.
        // Compared in a binary collation: the database default ignores case, but reading the row back does not.
        model.Entity<Subscription>(b =>
        {
            b.ToTable("Subscription", t =>
            {
                t.HasCheckConstraint("CK_Subscription_Source", OneOf("Source", SubscriptionCodes.Sources));
                t.HasCheckConstraint("CK_Subscription_Status", OneOf("Status", SubscriptionCodes.Statuses));
                t.HasCheckConstraint("CK_Subscription_Plan", OneOf("Plan", SubscriptionCodes.PlanCodes));
            });
            b.HasQueryFilter(x => x.UserId == CurrentUserId);
            b.Property(x => x.Id).ValueGeneratedNever();
            b.Property(x => x.UserId);
            b.Property(x => x.Source).HasMaxLength(20)
                .HasConversion<string>(v => SubscriptionCodes.Of(v), v => SubscriptionCodes.ParseSource(v));
            // An App Store original transaction id is short; a Google Play purchase token can run to a few hundred characters.
            b.Property(x => x.ExternalId).HasMaxLength(512);
            b.Property(x => x.Status).HasMaxLength(20)
                .HasConversion<string>(v => SubscriptionCodes.Of(v), v => SubscriptionCodes.ParseStatus(v));
            b.Property(x => x.Plan).HasMaxLength(20)
                .HasConversion<string>(v => SubscriptionCodes.Of(v), v => SubscriptionCodes.ParsePlan(v));
            b.Property(x => x.CreatedAt);
            b.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            // One row per store subscription: a billing notification replayed finds the row it made. A manual grant has no id.
            b.HasIndex(x => new { x.UserId, x.Source, x.ExternalId }).IsUnique().HasFilter("[ExternalId] IS NOT NULL");
        });

        model.Entity<Goal>(b =>
        {
            b.ToTable("Goal");
            b.HasQueryFilter(x => x.UserId == CurrentUserId);
            b.Property(x => x.Id).ValueGeneratedNever();
            b.Property(x => x.UserId);
            b.Property(x => x.Name).HasMaxLength(60);
            b.Property(x => x.StartedOn);
            b.Property(x => x.CreatedAt);
            b.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            // Contributions are part of the aggregate: EF fills the private list, and a goal's delete takes them with it.
            // The key carries UserId, so a contribution cannot point at another user's goal.
            b.HasMany(x => x.Contributions).WithOne()
                .HasForeignKey(x => new { x.UserId, x.GoalId }).HasPrincipalKey(x => new { x.UserId, x.Id })
                .OnDelete(DeleteBehavior.Cascade);
            // The key's unique constraint on (UserId, Id) is also the index for listing a user's goals.
            b.Navigation(x => x.Contributions).HasField("_contributions").UsePropertyAccessMode(PropertyAccessMode.Field);
        });

        model.Entity<GoalContribution>(b =>
        {
            b.ToTable("GoalContribution");
            b.HasQueryFilter(x => x.UserId == CurrentUserId);
            b.Property(x => x.Id).ValueGeneratedNever();
            b.Property(x => x.UserId);
            b.Property(x => x.GoalId);
            b.Property(x => x.Amount);
            b.Property(x => x.OccurredOn);
            b.Property(x => x.Note).HasMaxLength(280);
            b.Property(x => x.CreatedAt);
        });
    }

    private static string OneOf(string column, IEnumerable<string> codes) =>
        $"[{column}] COLLATE Latin1_General_100_BIN2 IN ({string.Join(", ", codes.Select(c => $"'{c}'"))})";
}
