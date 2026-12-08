namespace Budget.Domain.Tests;

public class GoalProgressTests
{
    // 1 Jan to 31 Dec 2026: 364 days between them, so day 182 is exactly halfway.
    private static readonly DateOnly Started = new(2026, 1, 1);
    private static readonly DateOnly Due = new(2026, 12, 31);
    private static readonly DateOnly Halfway = Started.AddDays(182);

    private static Goal WithSaved(decimal saved, decimal target = 1000m, DateOnly? targetDate = null)
    {
        var goal = new Goal(TestData.UserId, "Holiday", target, targetDate, Started, TestData.Now);
        if (saved > 0m)
        {
            goal.Contribute(saved, Started, null, TestData.Now);
        }

        return goal;
    }

    [Fact]
    public void Shows_saved_left_and_fraction()
    {
        var progress = GoalProgress.For(WithSaved(250m), Halfway);

        progress.Saved.Should().Be(250m);
        progress.Left.Should().Be(750m);
        progress.Fraction.Should().Be(0.25m);
    }

    [Fact]
    public void Without_a_target_date_there_is_no_pace()
    {
        var progress = GoalProgress.For(WithSaved(250m), Halfway);

        progress.Status.Should().Be(GoalStatus.Saving);
        progress.NeededPerCycle.Should().BeNull();
    }

    [Fact]
    public void Saving_past_the_target_is_reached_and_capped_at_one()
    {
        var progress = GoalProgress.For(WithSaved(1200m, targetDate: Due), Due.AddDays(10));

        progress.Status.Should().Be(GoalStatus.Reached);
        progress.Left.Should().Be(0m);
        progress.Fraction.Should().Be(1m);
        progress.NeededPerCycle.Should().BeNull();
    }

    [Theory]
    [InlineData(500, GoalStatus.OnTrack)]  // exactly the expected amount
    [InlineData(550, GoalStatus.OnTrack)]  // 5% of the target above is still on track
    [InlineData(450, GoalStatus.OnTrack)]  // and 5% below
    [InlineData(550.01, GoalStatus.Ahead)]
    [InlineData(449.99, GoalStatus.Behind)]
    public void Pace_is_judged_against_a_straight_line_within_five_percent_of_the_target(decimal saved, GoalStatus expected)
    {
        GoalProgress.For(WithSaved(saved, targetDate: Due), Halfway).Status.Should().Be(expected);
    }

    [Fact]
    public void On_the_first_day_nothing_is_expected_yet()
    {
        GoalProgress.For(WithSaved(0m, targetDate: Due), Started).Status.Should().Be(GoalStatus.OnTrack);
    }

    [Fact]
    public void A_date_before_the_start_counts_as_the_start()
    {
        GoalProgress.For(WithSaved(0m, targetDate: Due), Started.AddDays(-3)).Status.Should().Be(GoalStatus.OnTrack);
    }

    [Fact]
    public void Past_the_target_date_and_short_is_overdue_and_needs_the_rest_now()
    {
        var progress = GoalProgress.For(WithSaved(900m, targetDate: Due), Due.AddDays(1));

        progress.Status.Should().Be(GoalStatus.Overdue);
        progress.NeededPerCycle.Should().Be(100m);
    }

    [Fact]
    public void Needed_per_cycle_splits_what_is_left_over_the_30_day_cycles_remaining()
    {
        // 31 Oct to 31 Dec inclusive is 62 days: three cycles, the last one partial.
        var progress = GoalProgress.For(WithSaved(400m, targetDate: Due), new DateOnly(2026, 10, 31));

        progress.NeededPerCycle.Should().Be(200m);
    }

    [Fact]
    public void Needed_per_cycle_rounds_up_to_the_cent()
    {
        // 90 days left including today: three cycles, 100 / 3.
        var progress = GoalProgress.For(WithSaved(900m, targetDate: Due), Due.AddDays(-89));

        progress.NeededPerCycle.Should().Be(33.34m);
    }

    [Fact]
    public void On_the_target_date_itself_the_rest_is_due_in_one_cycle()
    {
        GoalProgress.For(WithSaved(900m, targetDate: Due), Due).NeededPerCycle.Should().Be(100m);
    }
}
