using Budget.Domain;
using FluentValidation;

namespace Budget.Application.Tests;

public sealed class GoalsTests
{
    // 10 Feb 2026, 1am UTC: 10 Feb 12pm in Sydney, so the user's today is 10 Feb.
    private static readonly DateTimeOffset Now = new(2026, 2, 10, 1, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Today = new(2026, 2, 10);
    private readonly FakeStore _store = new();
    private readonly FixedClock _clock = new(Now);

    public GoalsTests() => _store.SignIn();

    private Goals Sut() => new(_store, _store, _store, new UserToday(_store, _store, _clock), new DemoCaps(_store, _store, _store, _store), _clock);

    private Goal Seed(string name = "Holiday", decimal target = 1000m, DateOnly? targetDate = null, Guid? userId = null)
    {
        var goal = new Goal(userId ?? _store.Id, name, target, targetDate, Today.AddDays(-10), Now);
        _store.Goals.Add(goal);
        return goal;
    }

    [Fact]
    public async Task Create_starts_the_goal_on_the_users_today()
    {
        var dto = await Sut().CreateAsync(new CreateGoalRequest("  Holiday ", 3000m, new DateOnly(2026, 12, 31)));

        var goal = _store.Goals.Should().ContainSingle().Subject;
        goal.UserId.Should().Be(_store.Id);
        goal.Name.Should().Be("Holiday");
        goal.StartedOn.Should().Be(Today);
        dto.Id.Should().Be(goal.Id);
        dto.Saved.Should().Be(0m);
        dto.Left.Should().Be(3000m);
        dto.Status.Should().Be(GoalStatus.OnTrack);
        _store.Saves.Should().Be(1);
    }

    [Theory]
    [InlineData("", 10)]
    [InlineData("   ", 10)]
    [InlineData(null, 10)]
    [InlineData("A name that is far too long to fit in the sixty characters a goal name has", 10)]
    public async Task Create_validates_the_name(string? name, decimal target)
    {
        var act = () => Sut().CreateAsync(new CreateGoalRequest(name!, target, null));

        await act.Should().ThrowAsync<ValidationException>();
        _store.Goals.Should().BeEmpty();
    }

    [Fact]
    public async Task Create_refuses_a_target_date_that_is_not_after_today()
    {
        var act = () => Sut().CreateAsync(new CreateGoalRequest("Holiday", 10m, Today));

        (await act.Should().ThrowAsync<DomainException>()).Which.Code.Should().Be("goal.target-date");
    }

    [Fact]
    public async Task List_shows_only_my_goals_nearest_target_date_first_and_undated_last()
    {
        var undated = Seed("Rainy day");
        var later = Seed("Car", targetDate: new DateOnly(2027, 1, 1));
        var sooner = Seed("Holiday", targetDate: new DateOnly(2026, 6, 1));
        Seed("Not mine", userId: Guid.NewGuid());

        var list = await Sut().ListAsync();

        list.Select(g => g.Id).Should().Equal(sooner.Id, later.Id, undated.Id);
    }

    [Fact]
    public async Task Get_returns_the_goal_with_its_contributions_newest_first()
    {
        var goal = Seed();
        var older = goal.Contribute(100m, Today.AddDays(-5), "first", Now);
        var newer = goal.Contribute(50m, Today, null, Now);

        var detail = await Sut().GetAsync(goal.Id);

        detail.Goal.Saved.Should().Be(150m);
        detail.Contributions.Select(c => c.Id).Should().Equal(newer.Id, older.Id);
        detail.Contributions[1].Note.Should().Be("first");
    }

    [Fact]
    public async Task Another_users_goal_is_not_found()
    {
        var theirs = Seed(userId: Guid.NewGuid());

        var act = () => Sut().GetAsync(theirs.Id);

        (await act.Should().ThrowAsync<NotFoundException>()).Which.Code.Should().Be("goal.not-found");
    }

    [Fact]
    public async Task Edit_replaces_name_target_and_date()
    {
        var goal = Seed(targetDate: new DateOnly(2026, 6, 1));

        var dto = await Sut().EditAsync(goal.Id, new EditGoalRequest("Japan", 5000m, null));

        dto.Name.Should().Be("Japan");
        dto.Target.Should().Be(5000m);
        dto.TargetDate.Should().BeNull();
        dto.Status.Should().Be(GoalStatus.Saving);
        _store.Saves.Should().Be(1);
    }

    [Fact]
    public async Task Edit_validates_the_name()
    {
        var goal = Seed();

        var act = () => Sut().EditAsync(goal.Id, new EditGoalRequest(" ", 10m, null));

        await act.Should().ThrowAsync<ValidationException>();
        goal.Name.Should().Be("Holiday");
    }

    [Fact]
    public async Task Delete_removes_the_goal()
    {
        var goal = Seed();

        await Sut().DeleteAsync(goal.Id);

        _store.Goals.Should().BeEmpty();
        _store.Saves.Should().Be(1);
    }

    [Fact]
    public async Task Delete_of_another_users_goal_is_not_found_and_leaves_it()
    {
        Seed(userId: Guid.NewGuid());

        var act = () => Sut().DeleteAsync(_store.Goals[0].Id);

        await act.Should().ThrowAsync<NotFoundException>();
        _store.Goals.Should().HaveCount(1);
    }

    [Fact]
    public async Task Contribute_adds_money_and_returns_the_new_progress()
    {
        var goal = Seed();

        var dto = await Sut().ContributeAsync(goal.Id, new ContributeRequest(250m, Today, "  bonus  "));

        dto.Saved.Should().Be(250m);
        dto.Left.Should().Be(750m);
        goal.Contributions.Should().ContainSingle().Which.Note.Should().Be("bonus");
        _store.Saves.Should().Be(1);
    }

    [Fact]
    public async Task Contribute_validates_the_note_and_date()
    {
        var goal = Seed();

        var act = () => Sut().ContributeAsync(goal.Id, new ContributeRequest(1m, default, new string('x', 281)));

        await act.Should().ThrowAsync<ValidationException>();
    }

    [Fact]
    public async Task Remove_contribution_takes_it_off()
    {
        var goal = Seed();
        var contribution = goal.Contribute(100m, Today, null, Now);

        var dto = await Sut().RemoveContributionAsync(goal.Id, contribution.Id);

        dto.Saved.Should().Be(0m);
        _store.Saves.Should().Be(1);
    }

    [Fact]
    public async Task Remove_of_an_unknown_contribution_is_not_found()
    {
        var goal = Seed();

        var act = () => Sut().RemoveContributionAsync(goal.Id, Guid.NewGuid());

        (await act.Should().ThrowAsync<NotFoundException>()).Which.Code.Should().Be("goal.contribution-not-found");
    }

    [Fact]
    public async Task The_demo_user_stops_at_10_goals()
    {
        _store.SignIn(isDemo: true);
        for (var i = 0; i < DemoCaps.MaxGoals; i++)
        {
            Seed($"Goal {i}");
        }

        var act = () => Sut().CreateAsync(new CreateGoalRequest("One more", 10m, null));

        (await act.Should().ThrowAsync<DomainException>()).Which.Code.Should().Be("demo.cap.goals");
    }

    [Fact]
    public async Task The_demo_user_stops_at_200_contributions_a_goal()
    {
        _store.SignIn(isDemo: true);
        var goal = Seed(target: 100_000m);
        for (var i = 0; i < DemoCaps.MaxContributionsPerGoal; i++)
        {
            goal.Contribute(1m, Today, null, Now);
        }

        var act = () => Sut().ContributeAsync(goal.Id, new ContributeRequest(1m, Today, null));

        (await act.Should().ThrowAsync<DomainException>()).Which.Code.Should().Be("demo.cap.contributions");
    }

    [Fact]
    public async Task A_real_user_is_not_capped()
    {
        for (var i = 0; i < DemoCaps.MaxGoals; i++)
        {
            Seed($"Goal {i}");
        }

        await Sut().CreateAsync(new CreateGoalRequest("One more", 10m, null));

        _store.Goals.Should().HaveCount(DemoCaps.MaxGoals + 1);
    }

    [Fact]
    public async Task The_demo_note_cap_applies_to_contributions()
    {
        _store.SignIn(isDemo: true);
        var goal = Seed();

        var act = () => Sut().ContributeAsync(goal.Id, new ContributeRequest(1m, Today, new string('x', DemoCaps.MaxNoteLength + 1)));

        (await act.Should().ThrowAsync<DomainException>()).Which.Code.Should().Be("demo.cap.note");
    }
}
