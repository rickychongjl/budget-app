using Budget.Application;

namespace Budget.Api;

internal static class GoalEndpoints
{
    public static void MapGoals(this IEndpointRouteBuilder api)
    {
        var goals = api.MapGroup("/goals");

        goals.MapGet("/", (Goals useCase, CancellationToken ct) => useCase.ListAsync(ct));
        goals.MapGet("/{id:guid}", (Guid id, Goals useCase, CancellationToken ct) => useCase.GetAsync(id, ct));
        goals.MapPost("/", async (CreateGoalRequest request, Goals useCase, CancellationToken ct) =>
        {
            var goal = await useCase.CreateAsync(request, ct);
            return Results.Created($"/api/goals/{goal.Id}", goal);
        });
        // Replaces name, target and target date together, so PUT: a missing target date clears it.
        goals.MapPut("/{id:guid}", (Guid id, EditGoalRequest request, Goals useCase, CancellationToken ct) => useCase.EditAsync(id, request, ct));
        goals.MapDelete("/{id:guid}", async (Guid id, Goals useCase, CancellationToken ct) =>
        {
            await useCase.DeleteAsync(id, ct);
            return Results.NoContent();
        });

        // Both answer with the goal, so the screen gets its new progress without a second read.
        goals.MapPost("/{id:guid}/contributions", async (Guid id, ContributeRequest request, Goals useCase, CancellationToken ct) =>
            Results.Created($"/api/goals/{id}", await useCase.ContributeAsync(id, request, ct)));
        goals.MapDelete("/{id:guid}/contributions/{contributionId:guid}", (Guid id, Guid contributionId, Goals useCase, CancellationToken ct) =>
            useCase.RemoveContributionAsync(id, contributionId, ct));
    }
}
