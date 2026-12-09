using Budget.Domain;
using Microsoft.EntityFrameworkCore;

namespace Budget.Infrastructure.Tests;

// Goal and GoalContribution are tenant tables like the others, and a goal always comes back with its contributions.
[Collection(SqlServerCollection.Name)]
public class GoalTests(SqlServerFixture sql)
{
    private static Goal Holiday(User user) =>
        new(user.Id, "Holiday", 3000m, TestData.Jan1.AddDays(180), TestData.Jan1, TestData.Now);

    private async Task<Goal> SeedAsync(User user)
    {
        var goal = Holiday(user);
        goal.Contribute(500m, TestData.Jan1, "first", TestData.Now);
        goal.Contribute(-100m, TestData.Jan1.AddDays(3), null, TestData.Now.AddHours(1));
        await using var db = sql.ContextFor(user);
        new GoalRepository(db).Add(goal);
        await db.SaveChangesAsync();
        return goal;
    }

    [Fact]
    public async Task A_goal_round_trips_with_its_contributions()
    {
        var user = await sql.NewUserAsync();
        var goal = await SeedAsync(user);

        await using var db = sql.ContextFor(user);
        var repository = new GoalRepository(db);

        (await repository.GetAsync(goal.Id)).Should().BeEquivalentTo(goal);
        (await repository.ListAsync()).Should().ContainSingle().Which.Saved.Should().Be(400m);
    }

    [Fact]
    public async Task Contributions_added_and_removed_on_a_loaded_goal_are_saved()
    {
        var user = await sql.NewUserAsync();
        var goal = await SeedAsync(user);

        await using (var db = sql.ContextFor(user))
        {
            var loaded = (await new GoalRepository(db).GetAsync(goal.Id))!;
            loaded.RemoveContribution(loaded.Contributions.Single(c => c.Amount == -100m).Id, TestData.Now.AddDays(1));
            loaded.Contribute(250m, TestData.Jan1.AddDays(5), "more", TestData.Now.AddDays(1));
            loaded.Edit("Japan", 4000m, null, TestData.Now.AddDays(1));
            await db.SaveChangesAsync();
        }

        await using var check = sql.ContextFor(user);
        var read = (await new GoalRepository(check).GetAsync(goal.Id))!;
        read.Name.Should().Be("Japan");
        read.TargetDate.Should().BeNull();
        read.Contributions.Select(c => c.Amount).Should().BeEquivalentTo([500m, 250m]);
    }

    [Fact]
    public async Task Removing_a_goal_removes_its_contributions()
    {
        var user = await sql.NewUserAsync();
        var goal = await SeedAsync(user);

        await using (var db = sql.ContextFor(user))
        {
            var repository = new GoalRepository(db);
            repository.Remove((await repository.GetAsync(goal.Id))!);
            await db.SaveChangesAsync();
        }

        await using var check = sql.ContextFor(user);
        (await check.Goals.AnyAsync()).Should().BeFalse();
        (await check.GoalContributions.AnyAsync()).Should().BeFalse();
    }

    [Fact]
    public async Task Another_user_sees_none_of_them_and_cannot_write_one()
    {
        var owner = await sql.NewUserAsync();
        var goal = await SeedAsync(owner);
        var stranger = await sql.NewUserAsync();

        await using (var db = sql.ContextFor(stranger))
        {
            var repository = new GoalRepository(db);
            (await repository.ListAsync()).Should().BeEmpty();
            (await repository.GetAsync(goal.Id)).Should().BeNull();
            (await db.GoalContributions.AnyAsync()).Should().BeFalse();

            repository.Add(Holiday(owner));
            await db.Invoking(x => x.SaveChangesAsync()).Should().ThrowAsync<InvalidOperationException>();
        }

        await using var asOwner = sql.ContextFor(owner);
        (await asOwner.Goals.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Deleting_a_users_data_removes_their_goals_and_only_theirs()
    {
        var owner = await sql.NewUserAsync();
        var bystander = await sql.NewUserAsync();
        await SeedAsync(owner);
        await SeedAsync(bystander);

        await using (var db = sql.ContextFor(owner))
        {
            await new UserRepository(db).DeleteDataAsync(owner.Id);
            (await db.Goals.AnyAsync()).Should().BeFalse();
            (await db.GoalContributions.AnyAsync()).Should().BeFalse();
        }

        await using var other = sql.ContextFor(bystander);
        (await other.Goals.CountAsync()).Should().Be(1);
        (await other.GoalContributions.CountAsync()).Should().Be(2);
    }
}
