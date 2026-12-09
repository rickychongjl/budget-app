namespace Budget.Domain;

// Saving: no target date, so there is no pace to judge.
public enum GoalStatus
{
    Saving,
    OnTrack,
    Ahead,
    Behind,
    Overdue,
    Reached,
}
