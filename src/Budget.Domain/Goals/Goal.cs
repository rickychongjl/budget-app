using System.Diagnostics.CodeAnalysis;

namespace Budget.Domain;

// A longer-term savings target that lives outside the cycles. Contributions are tracking only: they never touch
// a cycle's balances or a category's spending. StartedOn is the user's local date when the goal was made, and is
// where the pace line starts.
public sealed class Goal
{
    private readonly List<GoalContribution> _contributions = [];

    public Goal(Guid userId, string name, decimal target, DateOnly? targetDate, DateOnly startedOn, DateTimeOffset now)
    {
        UserId = userId;
        StartedOn = startedOn;
        CreatedAt = now;
        Edit(name, target, targetDate, now);
    }

    // Persistence rebuilds a row, then sets every property.
    private Goal()
    {
        Name = null!;
    }

    public Guid Id { get; } = Guid.NewGuid();
    public Guid UserId { get; }
    public string Name { get; private set; }
    public decimal Target { get; private set; }
    public DateOnly? TargetDate { get; private set; }
    public DateOnly StartedOn { get; }
    public DateTimeOffset CreatedAt { get; }
    public DateTimeOffset UpdatedAt { get; private set; }
    public IReadOnlyList<GoalContribution> Contributions => _contributions;
    public decimal Saved => _contributions.Sum(c => c.Amount);

    [MemberNotNull(nameof(Name))]
    public void Edit(string name, decimal target, DateOnly? targetDate, DateTimeOffset now)
    {
        if (target <= 0m)
        {
            throw new DomainException("goal.target", "A goal's target must be more than zero.");
        }

        if (targetDate is { } date && date <= StartedOn)
        {
            throw new DomainException("goal.target-date", "A goal's target date must be after the day it started.");
        }

        Name = name;
        Target = Money.Balance(target);
        TargetDate = targetDate;
        UpdatedAt = now;
    }

    // A negative amount is a withdrawal, and cannot take the goal below zero.
    public GoalContribution Contribute(decimal amount, DateOnly occurredOn, string? note, DateTimeOffset now)
    {
        var contribution = new GoalContribution(this, Money.Amount(amount), occurredOn, note, now);
        EnsureNotOverdrawn(Saved + contribution.Amount);
        _contributions.Add(contribution);
        UpdatedAt = now;
        return contribution;
    }

    public void RemoveContribution(Guid contributionId, DateTimeOffset now)
    {
        var contribution = _contributions.SingleOrDefault(c => c.Id == contributionId)
            ?? throw new DomainException("goal.contribution-not-found", "The contribution was not found.");
        EnsureNotOverdrawn(Saved - contribution.Amount);
        _contributions.Remove(contribution);
        UpdatedAt = now;
    }

    private static void EnsureNotOverdrawn(decimal saved)
    {
        if (saved < 0m)
        {
            throw new DomainException("goal.overdrawn", "A goal cannot have less than nothing saved.");
        }
    }
}
