using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace FileNestSetup
{
    public class MainForm : Form
    {
        private readonly string installRoot;
        private readonly string appDir;
        private readonly string backendDir;
        private readonly string frontendDir;
        private readonly string repoUrl = "https://github.com/Ganesh-970/filenest.git";

        private Label lblGit;
        private Label lblPython;
        private Label lblNode;
        private Label lblStatus;
        private Button btnPrimary;
        private Button btnUpdate;
        private Button btnOpenFolder;
        private TextBox txtLog;
        private ProgressBar progressBar;
        private bool busy = false;

        public MainForm()
        {
            installRoot = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "FileNest"
            );
            appDir = Path.Combine(installRoot, "app");
            backendDir = Path.Combine(appDir, "backend");
            frontendDir = Path.Combine(appDir, "frontend");

            InitializeUi();
            RefreshChecks();
        }

        private void InitializeUi()
        {
            Text = "FileNest Setup & Launcher";
            ClientSize = new Size(560, 440);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(9, 9, 11);
            ForeColor = Color.FromArgb(250, 250, 250);
            Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);

            try
            {
                Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch { }

            var title = new Label
            {
                Text = "FileNest",
                Font = new Font("Segoe UI", 20f, FontStyle.Bold),
                ForeColor = Color.White,
                Location = new Point(24, 18),
                AutoSize = true
            };
            Controls.Add(title);

            var version = new Label
            {
                Text = "v1.1.0  •  Windows",
                Font = new Font("Consolas", 9f, FontStyle.Regular),
                ForeColor = Color.FromArgb(129, 140, 248),
                Location = new Point(26, 56),
                AutoSize = true
            };
            Controls.Add(version);

            var subtitle = new Label
            {
                Text = "Everything Your Files Need. In One Place.",
                ForeColor = Color.FromArgb(161, 161, 170),
                Location = new Point(26, 78),
                AutoSize = true
            };
            Controls.Add(subtitle);

            var panel = new Panel
            {
                Location = new Point(24, 110),
                Size = new Size(512, 62),
                BackColor = Color.FromArgb(17, 17, 21),
                BorderStyle = BorderStyle.FixedSingle
            };
            lblGit = MakeCheckLabel("Git: checking…", 14, 10);
            lblPython = MakeCheckLabel("Python: checking…", 180, 10);
            lblNode = MakeCheckLabel("Node.js: checking…", 350, 10);
            lblStatus = new Label
            {
                Text = "Install location: " + appDir,
                Font = new Font("Consolas", 8f),
                ForeColor = Color.FromArgb(113, 113, 122),
                Location = new Point(14, 36),
                Size = new Size(484, 18),
                AutoEllipsis = true
            };
            panel.Controls.Add(lblGit);
            panel.Controls.Add(lblPython);
            panel.Controls.Add(lblNode);
            panel.Controls.Add(lblStatus);
            Controls.Add(panel);

            btnPrimary = new Button
            {
                Text = "Install && Launch FileNest",
                Location = new Point(24, 188),
                Size = new Size(216, 40),
                BackColor = Color.FromArgb(244, 244, 245),
                ForeColor = Color.FromArgb(9, 9, 11),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnPrimary.FlatAppearance.BorderSize = 0;
            btnPrimary.Click += async (s, e) => await OnPrimaryClick();
            Controls.Add(btnPrimary);

            btnUpdate = new Button
            {
                Text = "Update",
                Location = new Point(252, 188),
                Size = new Size(126, 40),
                BackColor = Color.FromArgb(24, 24, 31),
                ForeColor = Color.FromArgb(244, 244, 245),
                FlatStyle = FlatStyle.Flat,
                Cursor = Cursors.Hand
            };
            btnUpdate.FlatAppearance.BorderColor = Color.FromArgb(46, 46, 56);
            btnUpdate.Click += async (s, e) => await RunInstallOrUpdate(false);
            Controls.Add(btnUpdate);

            btnOpenFolder = new Button
            {
                Text = "Open Folder",
                Location = new Point(390, 188),
                Size = new Size(146, 40),
                BackColor = Color.FromArgb(24, 24, 31),
                ForeColor = Color.FromArgb(244, 244, 245),
                FlatStyle = FlatStyle.Flat,
                Cursor = Cursors.Hand
            };
            btnOpenFolder.FlatAppearance.BorderColor = Color.FromArgb(46, 46, 56);
            btnOpenFolder.Click += (s, e) =>
            {
                Directory.CreateDirectory(installRoot);
                Process.Start("explorer.exe", installRoot);
            };
            Controls.Add(btnOpenFolder);

            progressBar = new ProgressBar
            {
                Location = new Point(24, 242),
                Size = new Size(512, 8),
                Style = ProgressBarStyle.Continuous,
                Value = 0
            };
            Controls.Add(progressBar);

            txtLog = new TextBox
            {
                Location = new Point(24, 262),
                Size = new Size(512, 154),
                Multiline = true,
                ReadOnly = true,
                ScrollBars = ScrollBars.Vertical,
                BackColor = Color.FromArgb(14, 14, 18),
                ForeColor = Color.FromArgb(212, 212, 216),
                BorderStyle = BorderStyle.FixedSingle,
                Font = new Font("Consolas", 8.5f)
            };
            Controls.Add(txtLog);
        }

        private Label MakeCheckLabel(string text, int x, int y)
        {
            return new Label
            {
                Text = text,
                Location = new Point(x, y),
                Size = new Size(160, 20),
                Font = new Font("Segoe UI", 9f, FontStyle.Bold),
                ForeColor = Color.FromArgb(161, 161, 170)
            };
        }

        private bool IsInstalled()
        {
            return File.Exists(Path.Combine(backendDir, @".venv\Scripts\uvicorn.exe"))
                && Directory.Exists(Path.Combine(frontendDir, "node_modules"));
        }

        private bool HasCommand(string cmd, string args)
        {
            try
            {
                var psi = new ProcessStartInfo(cmd, args)
                {
                    UseShellExecute = false,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    CreateNoWindow = true
                };
                using (var p = Process.Start(psi))
                {
                    p.WaitForExit(4000);
                    return p.ExitCode == 0;
                }
            }
            catch
            {
                return false;
            }
        }

        private void RefreshChecks()
        {
            bool hasGit = HasCommand("git", "--version");
            bool hasPy = HasCommand("python", "--version");
            bool hasNode = HasCommand("node", "--version");

            lblGit.Text = hasGit ? "● Git Ready" : "○ Git Missing";
            lblGit.ForeColor = hasGit ? Color.FromArgb(52, 211, 153) : Color.FromArgb(251, 191, 36);

            lblPython.Text = hasPy ? "● Python Ready" : "○ Python Missing";
            lblPython.ForeColor = hasPy ? Color.FromArgb(52, 211, 153) : Color.FromArgb(251, 191, 36);

            lblNode.Text = hasNode ? "● Node.js Ready" : "○ Node.js Missing";
            lblNode.ForeColor = hasNode ? Color.FromArgb(52, 211, 153) : Color.FromArgb(251, 191, 36);

            if (IsInstalled())
            {
                btnPrimary.Text = "Launch FileNest";
                btnUpdate.Enabled = true;
                Log("FileNest is installed and ready to launch.");
            }
            else
            {
                btnPrimary.Text = "Install && Launch FileNest";
                btnUpdate.Enabled = false;
                Log("Ready. Click 'Install & Launch FileNest' to set up locally.");
            }
        }

        private void Log(string line)
        {
            if (InvokeRequired)
            {
                BeginInvoke(new Action<string>(Log), line);
                return;
            }
            txtLog.AppendText(line + Environment.NewLine);
        }

        private void SetProgress(int value)
        {
            if (InvokeRequired)
            {
                BeginInvoke(new Action<int>(SetProgress), value);
                return;
            }
            progressBar.Value = Math.Max(0, Math.Min(100, value));
        }

        private void SetBusy(bool state)
        {
            busy = state;
            btnPrimary.Enabled = !state;
            btnUpdate.Enabled = !state && IsInstalled();
        }

        private async Task OnPrimaryClick()
        {
            if (busy) return;
            if (IsInstalled())
            {
                LaunchApp();
            }
            else
            {
                await RunInstallOrUpdate(true);
            }
        }

        private int RunStep(string fileName, string arguments, string workDir)
        {
            var psi = new ProcessStartInfo(fileName, arguments)
            {
                WorkingDirectory = workDir,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true
            };
            using (var proc = new Process { StartInfo = psi })
            {
                proc.OutputDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) Log(e.Data); };
                proc.ErrorDataReceived += (s, e) => { if (!string.IsNullOrEmpty(e.Data)) Log(e.Data); };
                proc.Start();
                proc.BeginOutputReadLine();
                proc.BeginErrorReadLine();
                proc.WaitForExit();
                return proc.ExitCode;
            }
        }

        private async Task RunInstallOrUpdate(bool launchAfter)
        {
            if (!HasCommand("git", "--version") || !HasCommand("python", "--version") || !HasCommand("node", "--version"))
            {
                MessageBox.Show(
                    "Git, Python 3.11+, and Node.js 20+ are required.\n\nPlease install the missing items shown in amber and restart FileNest Setup.",
                    "Prerequisites Missing",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning
                );
                return;
            }

            SetBusy(true);
            txtLog.Clear();
            SetProgress(5);

            try
            {
                await Task.Run(() =>
                {
                    Directory.CreateDirectory(installRoot);
                    if (!Directory.Exists(Path.Combine(appDir, ".git")))
                    {
                        Log("Cloning FileNest from GitHub...");
                        int rc = RunStep("git", "clone " + repoUrl + " \"" + appDir + "\"", installRoot);
                        if (rc != 0) throw new Exception("Git clone failed.");
                    }
                    else
                    {
                        Log("Updating FileNest repository...");
                        RunStep("git", "pull --ff-only", appDir);
                    }
                    SetProgress(30);

                    string venvDir = Path.Combine(backendDir, ".venv");
                    if (!Directory.Exists(venvDir))
                    {
                        Log("Creating Python virtual environment...");
                        int rc = RunStep("python", "-m venv .venv", backendDir);
                        if (rc != 0) throw new Exception("Failed to create Python venv.");
                    }
                    SetProgress(45);

                    Log("Installing Python backend dependencies...");
                    string pipExe = Path.Combine(venvDir, @"Scripts\pip.exe");
                    int rcPip = RunStep(pipExe, "install -r requirements.txt", backendDir);
                    if (rcPip != 0) throw new Exception("Backend dependency install failed.");
                    SetProgress(72);

                    Log("Installing frontend npm packages...");
                    int rcNpm = RunStep("cmd.exe", "/c npm install", frontendDir);
                    if (rcNpm != 0) throw new Exception("Frontend npm install failed.");
                    SetProgress(92);

                    CreateDesktopShortcut();
                    SetProgress(100);
                    Log("[DONE] FileNest is ready!");
                });

                RefreshChecks();
                if (launchAfter) LaunchApp();
            }
            catch (Exception ex)
            {
                Log("[ERROR] " + ex.Message);
                MessageBox.Show("Setup failed: " + ex.Message, "FileNest Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                SetBusy(false);
            }
        }

        private void CreateDesktopShortcut()
        {
            try
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string lnk = Path.Combine(desktop, "FileNest.lnk");
                string exe = Application.ExecutablePath;
                string ps = "$w=New-Object -ComObject WScript.Shell;"
                    + "$s=$w.CreateShortcut('" + lnk.Replace("'", "''") + "');"
                    + "$s.TargetPath='" + exe.Replace("'", "''") + "';"
                    + "$s.WorkingDirectory='" + installRoot.Replace("'", "''") + "';"
                    + "$s.Description='FileNest — All-in-One File Productivity Platform';"
                    + "$s.Save()";
                RunStep("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -Command \"" + ps + "\"", installRoot);
                Log("Desktop shortcut created: " + lnk);
            }
            catch (Exception ex)
            {
                Log("Could not create shortcut: " + ex.Message);
            }
        }

        private void LaunchApp()
        {
            try
            {
                string uvicorn = Path.Combine(backendDir, @".venv\Scripts\uvicorn.exe");
                Process.Start(new ProcessStartInfo(uvicorn, "app.main:app --host 127.0.0.1 --port 8000")
                {
                    WorkingDirectory = backendDir,
                    UseShellExecute = true,
                    WindowStyle = ProcessWindowStyle.Minimized
                });
                Process.Start(new ProcessStartInfo("cmd.exe", "/c npm run dev -- --host 127.0.0.1 --port 5173")
                {
                    WorkingDirectory = frontendDir,
                    UseShellExecute = true,
                    WindowStyle = ProcessWindowStyle.Minimized
                });
                Log("Starting backend (8000) and frontend (5173)...");
                Task.Delay(2500).ContinueWith(_ =>
                {
                    Process.Start(new ProcessStartInfo("http://127.0.0.1:5173") { UseShellExecute = true });
                });
            }
            catch (Exception ex)
            {
                Log("[ERROR] Failed to launch: " + ex.Message);
            }
        }
    }

    static class Program
    {
        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm());
        }
    }
}
