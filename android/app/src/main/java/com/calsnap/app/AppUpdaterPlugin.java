package com.calsnap.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final int MAX_REDIRECTS = 6;
    private static final int CONNECT_TIMEOUT_MS = 20000;
    private static final int READ_TIMEOUT_MS = 60000;
    private static final long PROGRESS_THROTTLE_MS = 120L;
    private static final String UPDATES_SUBDIR = "updates";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private volatile boolean cancelled = false;
    private volatile File lastDownloadedApk = null;

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String rawUrl = call.getString("url");
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("缺少安装包下载地址", "INVALID_URL");
            return;
        }
        final String trimmedUrl = rawUrl.trim();
        if (!trimmedUrl.startsWith("https://") && !trimmedUrl.startsWith("http://")) {
            call.reject("无效的下载地址协议", "INVALID_URL");
            return;
        }

        final String rawVersion = call.getString("version", "latest");
        final String sanitized = rawVersion != null ? rawVersion.replaceAll("[^a-zA-Z0-9._-]", "") : "";
        final String safeVersion = sanitized.isEmpty() ? "latest" : sanitized;

        if (!downloading.compareAndSet(false, true)) {
            call.reject("已有下载任务正在进行中", "DOWNLOAD_IN_PROGRESS");
            return;
        }

        cancelled = false;

        executor.execute(() -> {
            HttpURLConnection conn = null;
            File partFile = null;
            try {
                Context ctx = getContext();
                if (ctx == null) {
                    call.reject("应用上下文不可用", "NO_CONTEXT");
                    return;
                }

                File updatesDir = new File(ctx.getCacheDir(), UPDATES_SUBDIR);
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IOException("无法创建更新缓存目录");
                }

                cleanupOldFiles(updatesDir);

                partFile = new File(updatesDir, "CalSnap-" + safeVersion + ".apk.part");
                File apkFile = new File(updatesDir, "CalSnap-" + safeVersion + ".apk");

                conn = openConnectionWithRedirects(trimmedUrl);

                int statusCode = conn.getResponseCode();
                if (statusCode < 200 || statusCode >= 300) {
                    throw new IOException("下载服务器返回错误状态码 HTTP " + statusCode);
                }

                long totalBytes = conn.getContentLengthLong();
                long downloadedBytes = 0L;
                long lastEmitTime = 0L;

                emitProgress(totalBytes > 0 ? 0 : -1, 0L, totalBytes);

                try (
                    InputStream in = conn.getInputStream();
                    FileOutputStream out = new FileOutputStream(partFile)
                ) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelled) {
                            break;
                        }
                        out.write(buffer, 0, read);
                        downloadedBytes += read;

                        long now = System.currentTimeMillis();
                        if (now - lastEmitTime >= PROGRESS_THROTTLE_MS) {
                            int percent = totalBytes > 0
                                ? (int) Math.min(99L, (downloadedBytes * 100L) / totalBytes)
                                : -1;
                            emitProgress(percent, downloadedBytes, totalBytes);
                            lastEmitTime = now;
                        }
                    }
                    out.flush();
                }

                if (cancelled) {
                    deleteQuietly(partFile);
                    call.reject("已取消下载", "CANCELLED");
                    return;
                }

                if (!partFile.exists() || partFile.length() == 0L) {
                    deleteQuietly(partFile);
                    throw new IOException("下载的安装包为空，请重试");
                }

                if (apkFile.exists()) {
                    deleteQuietly(apkFile);
                }
                if (!partFile.renameTo(apkFile)) {
                    deleteQuietly(partFile);
                    throw new IOException("保存安装包文件失败");
                }
                partFile = null;

                long finalTotal = totalBytes > 0 ? totalBytes : downloadedBytes;
                emitProgress(100, downloadedBytes, finalTotal);

                triggerApkInstall(apkFile, call);
            } catch (Exception e) {
                deleteQuietly(partFile);
                String message = e.getMessage();
                call.reject(
                    (message != null && !message.isEmpty()) ? message : "下载安装包失败，请检查网络后重试",
                    "DOWNLOAD_FAILED",
                    e
                );
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                downloading.set(false);
            }
        });
    }

    @PluginMethod
    public void installDownloaded(PluginCall call) {
        File apkFile = lastDownloadedApk;
        if (apkFile == null || !apkFile.exists()) {
            apkFile = findLatestCachedApk();
        }
        if (apkFile == null || !apkFile.exists()) {
            call.reject("未找到已下载的安装包，请重新下载", "APK_NOT_FOUND");
            return;
        }
        triggerApkInstall(apkFile, call);
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelled = true;
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        cancelled = true;
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    private HttpURLConnection openConnectionWithRedirects(String initialUrl) throws IOException {
        URI currentUri = URI.create(initialUrl);
        for (int redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
            if (cancelled) {
                throw new IOException("已取消下载");
            }
            URL url = currentUri.toURL();
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "CalSnap-Android");
            conn.setRequestProperty("Accept", "application/octet-stream, application/vnd.android.package-archive, */*");

            int code = conn.getResponseCode();
            if (
                code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308
            ) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IOException("下载重定向缺少目标地址");
                }
                URI nextUri = currentUri.resolve(location.trim());
                String scheme = nextUri.getScheme();
                if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) {
                    throw new IOException("不支持的重定向协议");
                }
                currentUri = nextUri;
                continue;
            }
            return conn;
        }
        throw new IOException("下载重定向次数过多");
    }

    private void triggerApkInstall(File apkFile, PluginCall call) {
        lastDownloadedApk = apkFile;
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("应用上下文不可用", "NO_CONTEXT");
            return;
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
                Intent settingsIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(settingsIntent);

                JSObject res = new JSObject();
                res.put("status", "permission_required");
                res.put("filePath", apkFile.getAbsolutePath());
                call.resolve(res);
                return;
            }

            Uri contentUri = FileProvider.getUriForFile(
                ctx,
                ctx.getPackageName() + ".fileprovider",
                apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(installIntent);

            JSObject res = new JSObject();
            res.put("status", "installing");
            res.put("filePath", apkFile.getAbsolutePath());
            call.resolve(res);
        } catch (Exception e) {
            String message = e.getMessage();
            call.reject(
                (message != null && !message.isEmpty()) ? message : "调起系统安装界面失败",
                "INSTALL_FAILED",
                e
            );
        }
    }

    private void emitProgress(int percent, long downloadedBytes, long totalBytes) {
        JSObject data = new JSObject();
        data.put("percent", percent);
        data.put("downloadedBytes", downloadedBytes);
        data.put("totalBytes", totalBytes);
        notifyListeners("downloadProgress", data);
    }

    private void cleanupOldFiles(File updatesDir) {
        File[] files = updatesDir.listFiles();
        if (files == null) {
            return;
        }
        for (File file : files) {
            if (file.isFile() && (file.getName().endsWith(".apk") || file.getName().endsWith(".part"))) {
                deleteQuietly(file);
            }
        }
    }

    private File findLatestCachedApk() {
        Context ctx = getContext();
        if (ctx == null) {
            return null;
        }
        File updatesDir = new File(ctx.getCacheDir(), UPDATES_SUBDIR);
        File[] files = updatesDir.listFiles();
        if (files == null) {
            return null;
        }
        File latest = null;
        for (File file : files) {
            if (file.isFile() && file.getName().endsWith(".apk")) {
                if (latest == null || file.lastModified() > latest.lastModified()) {
                    latest = file;
                }
            }
        }
        return latest;
    }

    private void deleteQuietly(File file) {
        if (file != null && file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }
}
