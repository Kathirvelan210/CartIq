package com.smartcart.integration;

import com.smartcart.exception.ApiException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.concurrent.TimeUnit;
import org.springframework.http.HttpStatus;

/** Windows uses the same user-bound DPAPI store as the interactive CartIQ launcher. */
final class QuickCommerceKeyFile {
    private static boolean windows() { return java.io.File.separatorChar == '\\'; }
    private static Path file() {
        return Path.of(System.getProperty("user.home"), ".cartiq", "quickcommerce.key");
    }
    static String load(String fallback) {
        if (windows() || !Files.exists(file())) return fallback;
        try { return Files.readString(file()).strip(); }
        catch (IOException e) { throw unavailable(); }
    }
    static void save(String key) {
        try {
            if (windows()) {
                Path launcher = Path.of("..", "configuration", "Start-CartIqBackend.ps1").toAbsolutePath().normalize();
                if (!Files.isRegularFile(launcher)) throw unavailable();
                var process = new ProcessBuilder("powershell.exe","-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass",
                    "-File",launcher.toString(),"-ChangeQuickCommerceKey","-ReadKeyFromStdin")
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD).redirectError(ProcessBuilder.Redirect.DISCARD).start();
                try {
                    try (var input = process.getOutputStream()) { input.write((key + "\n").getBytes(StandardCharsets.US_ASCII)); }
                    if (!process.waitFor(12, TimeUnit.SECONDS) || process.exitValue()!=0) throw unavailable();
                } finally { if (process.isAlive()) process.destroyForcibly(); }
            } else {
                var destination = file();
                Files.createDirectories(destination.getParent(), PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
                var temp = Files.createTempFile(destination.getParent(), ".qc-", ".tmp",
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
                try {
                    Files.writeString(temp,key);
                    Files.move(temp,destination,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
                } finally { Files.deleteIfExists(temp); }
            }
        } catch (IOException e) { throw unavailable(); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw unavailable(); }
    }
    private static ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"CartIQ could not access the protected QuickCommerceAPI key store.");
    }
}
