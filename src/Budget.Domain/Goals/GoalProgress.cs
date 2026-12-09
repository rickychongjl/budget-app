namespace Budget.Domain;

// How a goal stands on a given day. Here rather than in a client so the web app and the native app agree.
// Fraction is 0 to 1. NeededPerCycle is what to put in each remaining 30-day cycle to finish on time, rounded up
// to the cent; null when there is no target date or the goal is reached.
public sealed record GoalProgress(decimal Saved, decimal Left, decimal Fraction, GoalStatus Status, decimal? NeededPerCycle)
{
    // Saved within this share of the target either side of the straight line from start to target date is on track.
    public const decimal Tolerance = 0.05m;

    public static GoalProgress For(Goal goal, DateOnly today)
    {
        var saved = goal.Saved;
        var left = Math.Max(0m, goal.Target - saved);
        var fraction = Math.Min(1m, saved / goal.Target);

        if (left == 0m)
        {
            return new(saved, left, fraction, GoalStatus.Reached, null);
        }

        if (goal.TargetDate is not { } due)
        {
            return new(saved, left, fraction, GoalStatus.Saving, null);
        }

        return new(saved, left, fraction, Pace(goal, saved, due, today), PerCycle(left, due, today));
    }

    private static GoalStatus Pace(Goal goal, decimal saved, DateOnly due, DateOnly today)
    {
        if (today > due)
        {
            return GoalStatus.Overdue;
        }

        var total = due.DayNumber - goal.StartedOn.DayNumber;
        var elapsed = Math.Max(0, today.DayNumber - goal.StartedOn.DayNumber);
        var expected = goal.Target * elapsed / total;
        var gap = saved - expected;
        var tolerance = goal.Target * Tolerance;

        return gap > tolerance ? GoalStatus.Ahead
            : gap < -tolerance ? GoalStatus.Behind
            : GoalStatus.OnTrack;
    }

    // Days left counts today. Past the date, the rest is due in one cycle.
    private static decimal PerCycle(decimal left, DateOnly due, DateOnly today)
    {
        var daysLeft = due.DayNumber - today.DayNumber + 1;
        var cycles = Math.Max(1, (daysLeft + Cycle.LengthInDays - 1) / Cycle.LengthInDays);
        return Math.Ceiling(left * 100m / cycles) / 100m;
    }
}
