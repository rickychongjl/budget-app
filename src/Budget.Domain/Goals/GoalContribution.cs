namespace Budget.Domain;

// Money put towards (or, when negative, taken from) a goal. Part of the Goal aggregate: only Goal makes one.
public sealed class GoalContribution
{
    internal GoalContribution(Goal goal, decimal amount, DateOnly occurredOn, string? note, DateTimeOffset now)
    {
        UserId = goal.UserId;
        GoalId = goal.Id;
        Amount = amount;
        OccurredOn = occurredOn;
        Note = note;
        CreatedAt = now;
    }

    // Persistence rebuilds a row, then sets every property.
    private GoalContribution()
    {
    }

    public Guid Id { get; } = Guid.NewGuid();
    public Guid UserId { get; }
    public Guid GoalId { get; }
    public decimal Amount { get; }
    public DateOnly OccurredOn { get; }
    public string? Note { get; }
    public DateTimeOffset CreatedAt { get; }
}
