using Budget.Domain;
using FluentValidation;

namespace Budget.Application;

// Progress is worked out on the user's today, by GoalProgress, so every client shows the same status.
public sealed record GoalDto(
    Guid Id,
    string Name,
    decimal Target,
    DateOnly? TargetDate,
    DateOnly StartedOn,
    decimal Saved,
    decimal Left,
    decimal Fraction,
    GoalStatus Status,
    decimal? NeededPerCycle,
    DateTimeOffset UpdatedAt);

public sealed record GoalContributionDto(Guid Id, decimal Amount, DateOnly OccurredOn, string? Note, DateTimeOffset CreatedAt);

public sealed record GoalDetailDto(GoalDto Goal, IReadOnlyList<GoalContributionDto> Contributions);

public sealed class Goals(
    ICurrentUser currentUser,
    IUnitOfWork unitOfWork,
    IGoalRepository goals,
    UserToday userToday,
    DemoCaps demoCaps,
    TimeProvider clock)
{
    // Nearest target date first, so Home can take the first few; goals without a date follow, oldest first.
    public async Task<IReadOnlyList<GoalDto>> ListAsync(CancellationToken ct = default)
    {
        var today = await userToday.GetAsync(ct);
        return [.. (await goals.ListAsync(ct))
            .OrderBy(g => g.TargetDate is null)
            .ThenBy(g => g.TargetDate)
            .ThenBy(g => g.CreatedAt)
            .Select(g => ToDto(g, today))];
    }

    public async Task<GoalDetailDto> GetAsync(Guid id, CancellationToken ct = default)
    {
        var goal = await FindAsync(id, ct);
        return new(ToDto(goal, await userToday.GetAsync(ct)), [.. goal.Contributions
            .OrderByDescending(c => c.OccurredOn)
            .ThenByDescending(c => c.CreatedAt)
            .Select(c => new GoalContributionDto(c.Id, c.Amount, c.OccurredOn, c.Note, c.CreatedAt))]);
    }

    public async Task<GoalDto> CreateAsync(CreateGoalRequest request, CancellationToken ct = default)
    {
        CreateGoalValidator.Instance.ValidateAndThrow(request);
        await demoCaps.EnsureCanAddGoalAsync((await goals.ListAsync(ct)).Count, ct);

        var today = await userToday.GetAsync(ct);
        var goal = new Goal(currentUser.Id, request.Name.Trim(), request.Target, request.TargetDate, today, clock.GetUtcNow());
        goals.Add(goal);
        await unitOfWork.SaveChangesAsync(ct);
        return ToDto(goal, today);
    }

    public async Task<GoalDto> EditAsync(Guid id, EditGoalRequest request, CancellationToken ct = default)
    {
        EditGoalValidator.Instance.ValidateAndThrow(request);

        var goal = await FindAsync(id, ct);
        goal.Edit(request.Name.Trim(), request.Target, request.TargetDate, clock.GetUtcNow());
        await unitOfWork.SaveChangesAsync(ct);
        return ToDto(goal, await userToday.GetAsync(ct));
    }

    public async Task DeleteAsync(Guid id, CancellationToken ct = default)
    {
        goals.Remove(await FindAsync(id, ct));
        await unitOfWork.SaveChangesAsync(ct);
    }

    public async Task<GoalDto> ContributeAsync(Guid id, ContributeRequest request, CancellationToken ct = default)
    {
        ContributeValidator.Instance.ValidateAndThrow(request);

        var goal = await FindAsync(id, ct);
        await demoCaps.EnsureCanAddContributionAsync(goal.Contributions.Count, ct);
        await demoCaps.EnsureNoteAllowedAsync(request.Note, ct);
        goal.Contribute(request.Amount, request.OccurredOn, Clean(request.Note), clock.GetUtcNow());
        await unitOfWork.SaveChangesAsync(ct);
        return ToDto(goal, await userToday.GetAsync(ct));
    }

    public async Task<GoalDto> RemoveContributionAsync(Guid id, Guid contributionId, CancellationToken ct = default)
    {
        var goal = await FindAsync(id, ct);
        if (goal.Contributions.All(c => c.Id != contributionId))
        {
            throw new NotFoundException("goal.contribution-not-found", "Contribution not found.");
        }

        goal.RemoveContribution(contributionId, clock.GetUtcNow());
        await unitOfWork.SaveChangesAsync(ct);
        return ToDto(goal, await userToday.GetAsync(ct));
    }

    private async Task<Goal> FindAsync(Guid id, CancellationToken ct) =>
        await goals.GetAsync(id, ct) ?? throw new NotFoundException("goal.not-found", "Goal not found.");

    private static string? Clean(string? note) => string.IsNullOrWhiteSpace(note) ? null : note.Trim();

    private static GoalDto ToDto(Goal goal, DateOnly today)
    {
        var progress = GoalProgress.For(goal, today);
        return new(goal.Id, goal.Name, goal.Target, goal.TargetDate, goal.StartedOn,
            progress.Saved, progress.Left, progress.Fraction, progress.Status, progress.NeededPerCycle, goal.UpdatedAt);
    }
}
