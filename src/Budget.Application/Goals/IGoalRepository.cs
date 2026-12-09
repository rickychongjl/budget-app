using Budget.Domain;

namespace Budget.Application;

// A goal always comes with its contributions: they are part of the aggregate and Saved is their sum.
public interface IGoalRepository
{
    Task<IReadOnlyList<Goal>> ListAsync(CancellationToken ct = default);
    Task<Goal?> GetAsync(Guid id, CancellationToken ct = default);
    void Add(Goal goal);
    void Remove(Goal goal);
}
