using FluentValidation;

namespace Budget.Application;

public sealed record CreateGoalRequest(string Name, decimal Target, DateOnly? TargetDate);

// Replaces all three fields: a null TargetDate clears it.
public sealed record EditGoalRequest(string Name, decimal Target, DateOnly? TargetDate);

// A negative Amount is a withdrawal.
public sealed record ContributeRequest(decimal Amount, DateOnly OccurredOn, string? Note);

// Lengths match the columns, so the user gets a field error instead of a database one. Money rules are the Domain's.
// The name is checked as it will be stored: trimmed.
internal static class GoalRules
{
    public static IRuleBuilderOptions<T, string> GoalName<T>(this IRuleBuilder<T, string> rule) => rule
        .Must(n => !string.IsNullOrWhiteSpace(n)).WithMessage("Give the goal a name.")
        .Must(n => n is null || n.Trim().Length <= 60).WithMessage("A goal name is at most 60 characters.");
}

internal sealed class CreateGoalValidator : AbstractValidator<CreateGoalRequest>
{
    public static readonly CreateGoalValidator Instance = new();

    private CreateGoalValidator() => RuleFor(r => r.Name).GoalName();
}

internal sealed class EditGoalValidator : AbstractValidator<EditGoalRequest>
{
    public static readonly EditGoalValidator Instance = new();

    private EditGoalValidator() => RuleFor(r => r.Name).GoalName();
}

internal sealed class ContributeValidator : AbstractValidator<ContributeRequest>
{
    public static readonly ContributeValidator Instance = new();

    private ContributeValidator()
    {
        RuleFor(r => r.OccurredOn).NotEmpty();
        RuleFor(r => r.Note).MaximumLength(280);
    }
}
