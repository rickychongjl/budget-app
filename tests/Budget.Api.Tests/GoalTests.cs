using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Budget.Api.Tests;

[Collection(ApiCollection.Name)]
public sealed class GoalTests(ApiFactory api)
{
    private static DateOnly Today =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTime.UtcNow, "Australia/Sydney"));

    private static string Iso(DateOnly date) => date.ToString("yyyy-MM-dd");

    private async Task<HttpClient> ClientAsync() => api.ClientFor(await api.NewUserAsync());

    private static async Task<JsonElement> CreateAsync(HttpClient client, string name = "Holiday", decimal target = 3000m) =>
        await (await client.PostAsJsonAsync("/api/goals", new { name, target, targetDate = Iso(Today.AddDays(90)) }))
            .Content.ReadFromJsonAsync<JsonElement>();

    [Fact]
    public async Task Create_is_201_with_the_goals_progress_and_it_is_listed()
    {
        var client = await ClientAsync();

        var response = await client.PostAsJsonAsync("/api/goals", new { name = "  Holiday ", target = 3000m, targetDate = Iso(Today.AddDays(90)) });

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var goal = await response.Content.ReadFromJsonAsync<JsonElement>();
        var id = goal.GetProperty("id").GetGuid();
        response.Headers.Location!.ToString().Should().Be($"/api/goals/{id}");
        goal.GetProperty("name").GetString().Should().Be("Holiday");
        goal.GetProperty("startedOn").GetString().Should().Be(Iso(Today));
        goal.GetProperty("saved").GetDecimal().Should().Be(0m);
        goal.GetProperty("status").GetString().Should().Be("OnTrack");

        var list = await client.GetFromJsonAsync<JsonElement>("/api/goals");
        list.EnumerateArray().Select(g => g.GetProperty("id").GetGuid()).Should().Equal(id);
    }

    [Fact]
    public async Task Get_returns_the_goal_with_its_contributions_newest_first()
    {
        var client = await ClientAsync();
        var id = (await CreateAsync(client)).GetProperty("id").GetGuid();
        await client.PostAsJsonAsync($"/api/goals/{id}/contributions", new { amount = 100m, occurredOn = Iso(Today.AddDays(-2)) });
        await client.PostAsJsonAsync($"/api/goals/{id}/contributions", new { amount = 50m, occurredOn = Iso(Today), note = "tips" });

        var detail = await client.GetFromJsonAsync<JsonElement>($"/api/goals/{id}");

        detail.GetProperty("goal").GetProperty("saved").GetDecimal().Should().Be(150m);
        detail.GetProperty("contributions").EnumerateArray().Select(c => c.GetProperty("amount").GetDecimal()).Should().Equal(50m, 100m);
        detail.GetProperty("contributions")[0].GetProperty("note").GetString().Should().Be("tips");
    }

    [Fact]
    public async Task Put_replaces_the_fields_and_a_missing_target_date_clears_it()
    {
        var client = await ClientAsync();
        var id = (await CreateAsync(client)).GetProperty("id").GetGuid();

        var response = await client.PutAsJsonAsync($"/api/goals/{id}", new { name = "Japan", target = 5000m });

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var goal = await response.Content.ReadFromJsonAsync<JsonElement>();
        goal.GetProperty("name").GetString().Should().Be("Japan");
        goal.GetProperty("target").GetDecimal().Should().Be(5000m);
        goal.GetProperty("targetDate").ValueKind.Should().Be(JsonValueKind.Null);
        goal.GetProperty("status").GetString().Should().Be("Saving");
    }

    [Fact]
    public async Task Delete_is_204_and_the_goal_is_gone()
    {
        var client = await ClientAsync();
        var id = (await CreateAsync(client)).GetProperty("id").GetGuid();
        await client.PostAsJsonAsync($"/api/goals/{id}/contributions", new { amount = 10m, occurredOn = Iso(Today) });

        (await client.DeleteAsync($"/api/goals/{id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);

        await HostTests.ShouldBeProblem(await client.GetAsync($"/api/goals/{id}"), HttpStatusCode.NotFound, "goal.not-found");
        (await client.GetFromJsonAsync<JsonElement>("/api/goals")).GetArrayLength().Should().Be(0);
    }

    [Fact]
    public async Task Contributing_is_201_and_removing_one_answers_with_the_goal()
    {
        var client = await ClientAsync();
        var id = (await CreateAsync(client)).GetProperty("id").GetGuid();

        var contributed = await client.PostAsJsonAsync($"/api/goals/{id}/contributions", new { amount = 300m, occurredOn = Iso(Today) });

        contributed.StatusCode.Should().Be(HttpStatusCode.Created);
        (await contributed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("saved").GetDecimal().Should().Be(300m);
        var contributionId = (await client.GetFromJsonAsync<JsonElement>($"/api/goals/{id}")).GetProperty("contributions")[0].GetProperty("id").GetGuid();

        var removed = await client.DeleteAsync($"/api/goals/{id}/contributions/{contributionId}");

        removed.StatusCode.Should().Be(HttpStatusCode.OK);
        (await removed.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("saved").GetDecimal().Should().Be(0m);
    }

    [Fact]
    public async Task Taking_out_more_than_is_saved_is_422()
    {
        var client = await ClientAsync();
        var id = (await CreateAsync(client)).GetProperty("id").GetGuid();
        await client.PostAsJsonAsync($"/api/goals/{id}/contributions", new { amount = 20m, occurredOn = Iso(Today) });

        var response = await client.PostAsJsonAsync($"/api/goals/{id}/contributions", new { amount = -50m, occurredOn = Iso(Today) });

        await HostTests.ShouldBeProblem(response, HttpStatusCode.UnprocessableEntity, "goal.overdrawn");
    }

    [Fact]
    public async Task An_unknown_goal_or_contribution_is_404()
    {
        var client = await ClientAsync();
        var id = (await CreateAsync(client)).GetProperty("id").GetGuid();

        await HostTests.ShouldBeProblem(await client.GetAsync($"/api/goals/{Guid.NewGuid()}"), HttpStatusCode.NotFound, "goal.not-found");
        await HostTests.ShouldBeProblem(
            await client.DeleteAsync($"/api/goals/{id}/contributions/{Guid.NewGuid()}"), HttpStatusCode.NotFound, "goal.contribution-not-found");
    }

    [Fact]
    public async Task A_bad_request_is_400_with_field_errors()
    {
        var client = await ClientAsync();

        var response = await client.PostAsJsonAsync("/api/goals", new { name = " ", target = 100m });

        var problem = await HostTests.ShouldBeProblem(response, HttpStatusCode.BadRequest, "validation");
        problem.GetProperty("errors").GetProperty("name").EnumerateArray().Should().ContainSingle();
    }

    [Fact]
    public async Task A_zero_target_is_422()
    {
        var response = await (await ClientAsync()).PostAsJsonAsync("/api/goals", new { name = "Nothing", target = 0m });

        await HostTests.ShouldBeProblem(response, HttpStatusCode.UnprocessableEntity, "goal.target");
    }

    // The client here sends no antiforgery token, as a cross-site form would not have one.
    [Fact]
    public async Task Every_goal_write_needs_the_antiforgery_token()
    {
        var user = await api.NewUserAsync();
        var id = (await CreateAsync(api.ClientFor(user))).GetProperty("id").GetGuid();
        var client = api.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        client.DefaultRequestHeaders.Add(TestAuth.Header, user.Id.ToString());

        var writes = new[]
        {
            client.PostAsJsonAsync("/api/goals", new { name = "Sneaky", target = 1m }),
            client.PutAsJsonAsync($"/api/goals/{id}", new { name = "Sneaky", target = 1m }),
            client.PostAsJsonAsync($"/api/goals/{id}/contributions", new { amount = 1m, occurredOn = Iso(Today) }),
            client.DeleteAsync($"/api/goals/{id}/contributions/{Guid.NewGuid()}"),
            client.DeleteAsync($"/api/goals/{id}"),
        };

        foreach (var write in writes)
        {
            await HostTests.ShouldBeProblem(await write, HttpStatusCode.BadRequest, "csrf.invalid");
        }

        var goals = await client.GetFromJsonAsync<JsonElement>("/api/goals");
        goals.EnumerateArray().Should().ContainSingle().Which.GetProperty("name").GetString().Should().Be("Holiday");
    }
}
