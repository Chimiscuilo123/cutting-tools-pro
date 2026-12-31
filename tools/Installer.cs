using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;

internal static class Program
{
    private static int Main(string[] args)
    {
        // CUTTING_TOOLS_* variables are the current names. The legacy
        // HERRAMIENTAS_CORTE_* names are still accepted as a fallback.
        string destination = FirstNonEmpty(
            Environment.GetEnvironmentVariable("CUTTING_TOOLS_DESTINATION"),
            Environment.GetEnvironmentVariable("HERRAMIENTAS_CORTE_DESTINO")
        );
        bool noDebugMode = IsEnabled(
            Environment.GetEnvironmentVariable("CUTTING_TOOLS_NO_DEBUG"),
            Environment.GetEnvironmentVariable("HERRAMIENTAS_CORTE_SIN_DEBUG")
        );
        bool noPause = IsEnabled(
            Environment.GetEnvironmentVariable("CUTTING_TOOLS_NO_PAUSE"),
            Environment.GetEnvironmentVariable("HERRAMIENTAS_CORTE_NO_PAUSE")
        );
        bool skipPythonDeps = IsEnabled(
            Environment.GetEnvironmentVariable("CUTTING_TOOLS_SKIP_PYTHON_DEPS"),
            null
        );
        bool debug = IsEnabled(
            Environment.GetEnvironmentVariable("CUTTING_TOOLS_DEBUG"),
            Environment.GetEnvironmentVariable("HERRAMIENTAS_CORTE_DEBUG")
        );

        for (int i = 0; i < args.Length; i++)
        {
            if (args[i].Equals("-Destination", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
            {
                destination = args[++i];
            }
            else if (args[i].Equals("-NoDebugMode", StringComparison.OrdinalIgnoreCase))
            {
                noDebugMode = true;
            }
            else if (args[i].Equals("-NoPause", StringComparison.OrdinalIgnoreCase))
            {
                noPause = true;
            }
            else if (args[i].Equals("-SkipPythonDeps", StringComparison.OrdinalIgnoreCase))
            {
                skipPythonDeps = true;
            }
        }

        string tempRoot = Path.Combine(
            Path.GetTempPath(),
            "CuttingToolsInstaller-" + Guid.NewGuid().ToString("N")
        );
        int exitCode = 1;
        try
        {
            Directory.CreateDirectory(tempRoot);
            ExtractPayload(tempRoot);

            string ps1 = Path.Combine(tempRoot, "install.ps1");
            if (!File.Exists(ps1))
            {
                throw new InvalidOperationException("The package does not contain install.ps1.");
            }

            StringBuilder arguments = new StringBuilder();
            arguments.Append("-NoProfile -ExecutionPolicy Bypass -File \"");
            arguments.Append(ps1.Replace("\"", "\\\""));
            arguments.Append("\"");

            if (!string.IsNullOrEmpty(destination))
            {
                arguments.Append(" -Destination \"");
                arguments.Append(destination.Replace("\"", "\\\""));
                arguments.Append("\"");
            }
            if (noDebugMode)
            {
                arguments.Append(" -NoDebugMode");
            }
            if (skipPythonDeps)
            {
                arguments.Append(" -SkipPythonDeps");
            }

            ProcessStartInfo psi = new ProcessStartInfo("powershell.exe", arguments.ToString());
            psi.UseShellExecute = false;
            psi.WorkingDirectory = tempRoot;
            using (Process process = Process.Start(psi))
            {
                if (process == null)
                {
                    throw new InvalidOperationException("PowerShell could not be started.");
                }
                process.WaitForExit();
                exitCode = process.ExitCode;
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine();
            Console.WriteLine("ERROR: " + (debug ? ex.ToString() : ex.Message));
            exitCode = 1;
        }
        finally
        {
            try
            {
                Directory.Delete(tempRoot, true);
            }
            catch
            {
                // Windows may keep a file open for a few milliseconds.
            }
        }

        if (!noPause)
        {
            Console.WriteLine();
            Console.WriteLine("Press Enter to close...");
            try
            {
                Console.ReadLine();
            }
            catch
            {
            }
        }

        return exitCode;
    }

    private static string FirstNonEmpty(string primary, string fallback)
    {
        return string.IsNullOrEmpty(primary) ? fallback : primary;
    }

    private static bool IsEnabled(string primary, string fallback)
    {
        string value = string.IsNullOrEmpty(primary) ? fallback : primary;
        return value == "1";
    }

    private static void ExtractPayload(string root)
    {
        using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
        {
            if (stream == null)
            {
                throw new InvalidOperationException("The installer's internal package was not found.");
            }

            using (ZipArchive zip = new ZipArchive(stream, ZipArchiveMode.Read))
            {
                string prefix = Path.GetFullPath(root);
                if (!prefix.EndsWith(Path.DirectorySeparatorChar.ToString()))
                {
                    prefix += Path.DirectorySeparatorChar;
                }

                foreach (ZipArchiveEntry entry in zip.Entries)
                {
                    string relative = entry.FullName.Replace('/', Path.DirectorySeparatorChar);
                    if (relative.EndsWith(Path.DirectorySeparatorChar.ToString()))
                    {
                        continue;
                    }

                    string target = Path.GetFullPath(Path.Combine(root, relative));
                    if (!target.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                    {
                        throw new InvalidDataException("Invalid path inside the package.");
                    }

                    string directory = Path.GetDirectoryName(target);
                    if (!string.IsNullOrEmpty(directory))
                    {
                        Directory.CreateDirectory(directory);
                    }
                    using (Stream input = entry.Open())
                    using (FileStream output = File.Create(target))
                    {
                        input.CopyTo(output);
                    }
                }
            }
        }
    }
}
