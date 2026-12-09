using Budget.Domain;

namespace Budget.Application;

// The demo user is public and shared, so its data is bounded. It is a normal user everywhere else;
// these limits are the only place IsDemo changes behaviour. The nightly reset clears whatever accumulates.
public sealed class DemoCaps(ICurrentUser currentUser, IUserRepository users, ICategoryRepository categories, ITransactionRepository transactions)
{
    public const int MaxCategories = 20;
    public const int MaxTransactions = 500;
    public const int MaxNoteLength = 200;
    public const int MaxGoals = 10;
    public const int MaxContributionsPerGoal = 200;

    public async Task EnsureCanAddCategoryAsync(CancellationToken ct = default)
    {
        if (await IsDemoAsync(ct) && (await categories.ListAsync(ct)).Count >= MaxCategories)
        {
            throw new DomainException("demo.cap.categories", $"The demo is limited to {MaxCategories} categories.");
        }
    }

    public async Task EnsureCanAddTransactionAsync(CancellationToken ct = default)
    {
        if (await IsDemoAsync(ct) && await transactions.CountAsync(ct) >= MaxTransactions)
        {
            throw new DomainException("demo.cap.transactions", $"The demo is limited to {MaxTransactions} transactions.");
        }
    }

    // Counts are passed in because the caller already has them, so this needs no goal repository.
    public async Task EnsureCanAddGoalAsync(int goals, CancellationToken ct = default)
    {
        if (goals >= MaxGoals && await IsDemoAsync(ct))
        {
            throw new DomainException("demo.cap.goals", $"The demo is limited to {MaxGoals} goals.");
        }
    }

    public async Task EnsureCanAddContributionAsync(int contributions, CancellationToken ct = default)
    {
        if (contributions >= MaxContributionsPerGoal && await IsDemoAsync(ct))
        {
            throw new DomainException("demo.cap.contributions", $"The demo is limited to {MaxContributionsPerGoal} contributions a goal.");
        }
    }

    public async Task EnsureNoteAllowedAsync(string? note, CancellationToken ct = default)
    {
        if (note?.Length > MaxNoteLength && await IsDemoAsync(ct))
        {
            throw new DomainException("demo.cap.note", $"Notes in the demo are limited to {MaxNoteLength} characters.");
        }
    }

    private async Task<bool> IsDemoAsync(CancellationToken ct) => (await users.GetAsync(currentUser.Id, ct))?.IsDemo == true;
}
