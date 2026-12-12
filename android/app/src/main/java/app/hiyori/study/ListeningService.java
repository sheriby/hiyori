package app.hiyori.study;

import android.content.Intent;
import android.net.Uri;
import androidx.media3.common.*;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import java.io.File;

public class ListeningService extends MediaSessionService {
    static volatile boolean active;
    private MediaSession session;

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
        active = true;
    }

    @Override public MediaSession onGetSession(MediaSession.ControllerInfo controller) {
        return session;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || !intent.hasExtra("clips")) return super.onStartCommand(intent, flags, startId);
        Player player = session.getPlayer();
        player.clearMediaItems();
        String[] clips = intent.getStringArrayExtra("clips");
        for (int i = 0; i < clips.length; i++) {
            File file = new File(getFilesDir(), "lessons-v1/" + clips[i]);
            Uri uri = file.isFile() ? Uri.fromFile(file) : Uri.parse("asset:///public/" + clips[i]);
            MediaMetadata metadata = new MediaMetadata.Builder()
                .setTitle(intent.getStringExtra("title"))
                .setArtist("hiyori · " + (i + 1) + " / " + clips.length).build();
            // Keep the Bluetooth lead-in on first play only.
            player.addMediaItem(new MediaItem.Builder().setUri(uri).setMediaMetadata(metadata)
                .setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder()
                    .setStartPositionMs(i == intent.getIntExtra("index", 0) ? 0 : 1056).build()).build());
        }
        player.seekToDefaultPosition(intent.getIntExtra("index", 0));
        player.setPlaybackSpeed(intent.getFloatExtra("speed", 1f));
        player.setVolume(intent.getFloatExtra("volume", 1f));
        player.prepare();
        player.play();
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        active = false;
        session.getPlayer().release();
        session.release();
        super.onDestroy();
    }
}
