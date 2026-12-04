[CmdletBinding()]
param([ValidateSet('Owner','Razorpay')] [string] $Setting='Owner', [string] $OwnerEmail, [switch] $Dialog)
$ErrorActionPreference='Stop'
$folder=Join-Path $env:LOCALAPPDATA 'CartIQ'
[void][IO.Directory]::CreateDirectory($folder)
# Windows DPAPI binds each encrypted value to this Windows login. No secrets enter the project.
$values=@{}
if ($Setting -eq 'Owner' -and $Dialog) {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing
    $form = New-Object Windows.Forms.Form
    $form.Text = 'CartIQ - RS Store owner setup'
    $form.StartPosition = 'CenterScreen'
    $form.TopMost = $true
    $form.FormBorderStyle = 'FixedDialog'
    $form.MaximizeBox = $false
    $form.ClientSize = New-Object Drawing.Size(440,260)
    $form.Font = New-Object Drawing.Font('Segoe UI',10)
    function Add-FieldLabel($text,$y) {
        $label = New-Object Windows.Forms.Label
        $label.Text=$text; $label.AutoSize=$true; $label.Location=New-Object Drawing.Point(20,$y)
        $form.Controls.Add($label)
    }
    Add-FieldLabel 'Super admin email' 16
    $login = New-Object Windows.Forms.TextBox
    $login.SetBounds(20,42,400,28); $login.Text=$OwnerEmail
    $form.Controls.Add($login)
    Add-FieldLabel 'New password (at least 12 characters)' 86
    $entry = New-Object Windows.Forms.TextBox
    $entry.SetBounds(20,112,400,28); $entry.UseSystemPasswordChar=$true
    $form.Controls.Add($entry)
    $feedback=New-Object Windows.Forms.Label
    $feedback.SetBounds(20,150,400,42); $feedback.ForeColor=[Drawing.Color]::DarkRed
    $form.Controls.Add($feedback)
    $save=New-Object Windows.Forms.Button
    $save.Text='Save owner settings'; $save.SetBounds(218,197,202,42)
    $form.Controls.Add($save); $form.AcceptButton=$save
    $save.Add_Click({
        if($login.Text.Trim() -notmatch '^[^ @]+@[^ @]+\.[^ @]+$' -or $login.Text.Trim().Length -gt 254){
            $feedback.Text='Enter a valid email login.';return
        }
        if($entry.Text.Length -lt 12 -or [Text.Encoding]::UTF8.GetByteCount($entry.Text) -gt 72){
            $feedback.Text='Use at least 12 characters and at most 72 UTF-8 bytes.';return
        }
        $values.RS_SUPER_ADMIN_EMAIL=ConvertTo-SecureString $login.Text.Trim() -AsPlainText -Force
        $values.RS_SUPER_ADMIN_PASSWORD=ConvertTo-SecureString $entry.Text -AsPlainText -Force
        $entry.Clear(); $form.DialogResult=[Windows.Forms.DialogResult]::OK
    })
    $form.Add_Shown({$form.Activate();if($login.Text){[void]$entry.Focus()}})
    try { if($form.ShowDialog() -ne [Windows.Forms.DialogResult]::OK){return} }
    finally { $form.Dispose() }
} elseif ($Setting -eq 'Owner') {
    do {
        $email=if ($OwnerEmail) { $OwnerEmail.Trim() } else { (Read-Host 'Unused email for your RS Store super admin').Trim() }
        $validEmail = $email -match '^[^ @]+@[^ @]+\.[^ @]+$' -and $email.Length -le 254
        if (!$validEmail) { $OwnerEmail=''; Write-Host 'Enter a valid email login.' }
    } until ($validEmail)
    Write-Host "Setting up the RS Store owner $email"
    $values.RS_SUPER_ADMIN_EMAIL=ConvertTo-SecureString $email -AsPlainText -Force
    do {
        $password=Read-Host 'New super admin password (12 characters minimum)' -AsSecureString
        $validPassword=$password.Length -ge 12 -and [Text.Encoding]::UTF8.GetByteCount([Net.NetworkCredential]::new('', $password).Password) -le 72
        if (!$validPassword) { Write-Host 'Use at least 12 characters and no more than 72 UTF-8 bytes.' }
    } until ($validPassword)
    $values.RS_SUPER_ADMIN_PASSWORD=$password
} else {
    foreach ($name in 'RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET') {
        $value=Read-Host $name -AsSecureString
        if (!$value.Length) { throw "A value is required for $name." }
        $values[$name]=$value
    }
}
$encrypted=@{}
foreach ($name in $values.Keys) { $encrypted[$name]=ConvertFrom-SecureString $values[$name] }
$file=Join-Path $folder "rs-$Setting.dpapi.json"
$temp="$file.$([guid]::NewGuid()).tmp"
try {
    [IO.File]::WriteAllText($temp,($encrypted | ConvertTo-Json -Compress))
    if ([IO.File]::Exists($file)) { [IO.File]::Replace($temp,$file,$null) } else { [IO.File]::Move($temp,$file) }
} finally {
    if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
}
if ($Dialog) { [void][Windows.Forms.MessageBox]::Show('Owner settings saved on this PC.', 'CartIQ') }
Write-Host 'Saved for the local backend. Restart CartIQ to load these settings.'

