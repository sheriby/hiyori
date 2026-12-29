package app.hiyori.study;

import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.media3.common.*;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import java.io.File;

public class ListeningService extends MediaSessionService {
    static final String ACTION_SET_SPEED = "app.hiyori.study.action.SET_SPEED";
    static volatile boolean active;
    private static volatile ListeningService instance;
    private MediaSession session;

    private static float clampSpeed(float rawSpeed) {
        return (Float.isFinite(rawSpeed) && rawSpeed >= 0.25f && rawSpeed <= 4f) ? rawSpeed : 1f;
    }

    static boolean updateSpeed(float rawSpeed) {
        ListeningService svc = instance;
        if (svc == null || !active) return false;
        float speed = clampSpeed(rawSpeed);
        new Handler(Looper.getMainLooper()).post(() -> {
            MediaSession s = svc.session;
            if (s != null) {
                s.getPlayer().setPlaybackSpeed(speed);
            }
        });
        return true;
    }

    @Override public void onCreate() {
        super.onCreate();
        ExoPlayer player = new ExoPlayer.Builder(this)
            .setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build(), true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_LOCAL)
            .build();
        player.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_ENDED) stopSelf();
            }
            @Override public void onPlayerError(PlaybackException error) { stopSelf(); }
        });
        session = new MediaSession.Builder(this, player).build();
        instance = this;
        active = true;
    }

    @Override public MediaSession onGetSession(MediaSession.ControllerInfo controller) {
        return session;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return super.onStartCommand(intent, flags, startId);
        if (ACTION_SET_SPEED.equals(intent.getAction())) {
            if (session != null) {
                session.getPlayer().setPlaybackSpeed(clampSpeed(intent.getFloatExtra("speed", 1f)));
            }
            return START_NOT_STICKY;
        }
        if (!intent.hasExtra("clips")) return super.onStartCommand(intent, flags, startId);
        String[] clips = intent.getStringArrayExtra("clips");
        if (clips == null || clips.length == 0 || session == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        Player player = session.getPlayer();
        player.clearMediaItems();
        String title = intent.getStringExtra("title");
        if (title == null || title.isEmpty()) title = "hiyori";
        for (int i = 0; i < clips.length; i++) {
            String clip = clips[i];
            if (!CourseAudio.valid(clip)) continue;
            File file = new File(getFilesDir(), "lessons-v1/" + clip);
            Uri uri = file.isFile() ? Uri.fromFile(file) : Uri.parse("asset:///public/" + clip);
            MediaMetadata metadata = new MediaMetadata.Builder()
                .setTitle(title)
                .setArtist("hiyori · " + (i + 1) + " / " + clips.length).build();
            player.addMediaItem(new MediaItem.Builder().setUri(uri).setMediaMetadata(metadata).build());
        }
        if (player.getMediaItemCount() == 0) {
            stopSelf();
            return START_NOT_STICKY;
        }
        int index = Math.max(0, Math.min(player.getMediaItemCount() - 1, intent.getIntExtra("index", 0)));
        float speed = clampSpeed(intent.getFloatExtra("speed", 1f));
        float rawVolume = intent.getFloatExtra("volume", 1f);
        float volume = Float.isFinite(rawVolume) ? Math.max(0f, Math.min(1f, rawVolume)) : 1f;
        player.seekToDefaultPosition(index);
        player.setPlaybackSpeed(speed);
        player.setVolume(volume);
        player.prepare();
        player.play();
        return START_NOT_STICKY;
    }

    @Override public void onTaskRemoved(Intent rootIntent) {
        if (session == null || !session.getPlayer().getPlayWhenReady()) {
            stopSelf();
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override public void onDestroy() {
        active = false;
        instance = null;
        if (session != null) {
            session.getPlayer().release();
            session.release();
            session = null;
        }
        super.onDestroy();
    }
}
