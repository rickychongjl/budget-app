using System.Reflection;

namespace Budget.Domain.Tests;

public class ArchitectureTests
{
    [Fact]
    public void Domain_references_nothing_outward()
    {
        var references = Assembly.Load("Budget.Domain").GetReferencedAssemblies();

        Assert.DoesNotContain(references, r =>
            r.Name!.StartsWith("Budget.") || r.Name.StartsWith("Microsoft.EntityFrameworkCore"));
    }

    // AGENTS.md allows IgnoreQueryFilters only in reset-demo and the seed, and neither needs it today.
    // Add a path (relative to src/) here only with a comment saying why bypassing the tenant filter is safe there.
    private static readonly string[] MayIgnoreQueryFilters = [];

    [Fact]
    public void Nothing_bypasses_the_tenant_filter()
    {
        var src = Path.Combine(RepoRoot(), "src");
        var offenders = Directory.EnumerateFiles(src, "*.cs", SearchOption.AllDirectories)
            .Select(f => Path.GetRelativePath(src, f).Replace('\\', '/'))
            .Where(f => !f.Contains("/bin/") && !f.Contains("/obj/"))
            .Where(f => File.ReadAllText(Path.Combine(src, f)).Contains("IgnoreQueryFilters"))
            .Except(MayIgnoreQueryFilters)
            .ToList();

        Assert.Empty(offenders);
    }

    private static string RepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "Budget.sln")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new InvalidOperationException("Budget.sln not found above the test output folder.");
    }
}
