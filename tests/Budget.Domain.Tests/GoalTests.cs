namespace Budget.Domain.Tests;

public class GoalTests
{
    private static readonly DateOnly Started = new(2026, 1, 1);

    private static Goal Create(decimal target = 1000m, DateOnly? targetDate = null) =>
        new(TestData.UserId, "Holiday", target, targetDate, Started, TestData.Now);

    [Fact]
    public void Starts_empty_on_the_day_it_was_made()
    {
        var goal = Create(targetDate: new DateOnly(2026, 12, 31));

        goal.UserId.Should().Be(TestData.UserId);
        goal.Name.Should().Be("Holiday");
        goal.Target.Should().Be(1000m);
        goal.TargetDate.Should().Be(new DateOnly(2026, 12, 31));
        goal.StartedOn.Should().Be(Started);
        goal.Saved.Should().Be(0m);
        goal.Contributions.Should().BeEmpty();
        goal.CreatedAt.Should().Be(TestData.Now);
        goal.UpdatedAt.Should().Be(TestData.Now);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    public void Target_must_be_positive(decimal target)
    {
        var act = () => Create(target);

        act.Should().Throw<DomainException>().Which.Code.Should().Be("goal.target");
    }

    [Fact]
    public void Target_is_money()
    {
        var act = () => Create(10.005m);

        act.Should().Throw<DomainException>().Which.Code.Should().Be("money.scale");
    }

    [Fact]
    public void Target_date_must_be_after_the_start()
    {
        var act = () => Create(targetDate: Started);

        act.Should().Throw<DomainException>().Which.Code.Should().Be("goal.target-date");
    }

    [Fact]
    public void Contributions_add_up_and_a_negative_one_is_a_withdrawal()
    {
        var goal = Create();

        var first = goal.Contribute(300m, new DateOnly(2026, 1, 5), "pay day", TestData.Now);
        goal.Contribute(-50m, new DateOnly(2026, 1, 6), null, TestData.Now);

        goal.Saved.Should().Be(250m);
        goal.Contributions.Should().HaveCount(2);
        first.GoalId.Should().Be(goal.Id);
        first.UserId.Should().Be(goal.UserId);
        first.Amount.Should().Be(300m);
        first.OccurredOn.Should().Be(new DateOnly(2026, 1, 5));
        first.Note.Should().Be("pay day");
        first.CreatedAt.Should().Be(TestData.Now);
    }

    [Fact]
    public void A_withdrawal_cannot_take_more_than_is_saved()
    {
        var goal = Create();
        goal.Contribute(100m, Started, null, TestData.Now);

        var act = () => goal.Contribute(-100.01m, Started, null, TestData.Now);

        act.Should().Throw<DomainException>().Which.Code.Should().Be("goal.overdrawn");
        goal.Saved.Should().Be(100m);
    }

    [Fact]
    public void A_contribution_cannot_be_zero()
    {
        var act = () => Create().Contribute(0m, Started, null, TestData.Now);

        act.Should().Throw<DomainException>().Which.Code.Should().Be("money.zero");
    }

    [Fact]
    public void Removing_a_contribution_takes_it_off_the_total()
    {
        var goal = Create();
        var deposit = goal.Contribute(100m, Started, null, TestData.Now);
        goal.Contribute(40m, Started, null, TestData.Now);
        var later = TestData.Now.AddDays(1);

        goal.RemoveContribution(deposit.Id, later);

        goal.Saved.Should().Be(40m);
        goal.UpdatedAt.Should().Be(later);
    }

    [Fact]
    public void Removing_a_deposit_that_a_withdrawal_relied_on_is_refused()
    {
        var goal = Create();
        var deposit = goal.Contribute(100m, Started, null, TestData.Now);
        goal.Contribute(-80m, Started, null, TestData.Now);

        var act = () => goal.RemoveContribution(deposit.Id, TestData.Now);

        act.Should().Throw<DomainException>().Which.Code.Should().Be("goal.overdrawn");
        goal.Contributions.Should().HaveCount(2);
    }

    [Fact]
    public void Removing_an_unknown_contribution_is_refused()
    {
        var act = () => Create().RemoveContribution(Guid.NewGuid(), TestData.Now);

        act.Should().Throw<DomainException>().Which.Code.Should().Be("goal.contribution-not-found");
    }

    [Fact]
    public void Edit_changes_name_target_and_date()
    {
        var goal = Create();
        var later = TestData.Now.AddDays(1);

        goal.Edit("Japan", 4000m, new DateOnly(2027, 6, 1), later);

        goal.Name.Should().Be("Japan");
        goal.Target.Should().Be(4000m);
        goal.TargetDate.Should().Be(new DateOnly(2027, 6, 1));
        goal.UpdatedAt.Should().Be(later);
    }

    [Fact]
    public void Edit_keeps_the_same_rules()
    {
        var goal = Create();

        goal.Invoking(g => g.Edit("Japan", 0m, null, TestData.Now)).Should().Throw<DomainException>().Which.Code.Should().Be("goal.target");
        goal.Invoking(g => g.Edit("Japan", 10m, Started.AddDays(-1), TestData.Now)).Should().Throw<DomainException>().Which.Code.Should().Be("goal.target-date");
    }
}
