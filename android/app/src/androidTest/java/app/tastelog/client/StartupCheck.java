package app.tastelog.client;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

/** Run on a fresh emulator. Never configure a server or supply login information. */
public class StartupCheck extends Instrumentation {
    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        start();
    }

    @Override public void onStart() {
        Bundle summary = new Bundle();
        Activity activity = null;
        try {
            Intent intent = new Intent(getTargetContext(), LibraryActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .setAction(Intent.ACTION_SEND)
                .setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, "https://openlibrary.org/books/OL123M");
            activity = startActivitySync(intent);
            Activity client = activity;
            waitForIdleSync();
            runOnMainSync(() -> {
                View root = client.findViewById(android.R.id.content);
                EditText address = find(root, EditText.class, null);
                Button open = find(root, Button.class, "Open library");
                if (address == null || open == null || address.getText().length() > 0) return;
                if (find(root, TextView.class, "One shared link is waiting for your review.") == null) return;
                address.setText("http://example.invalid");
                open.performClick();
                if (address.getError() != null) summary.putString("startup", "PASS");
            });
        } finally {
            if (activity != null) activity.finish();
            finish(summary.containsKey("startup") ? Activity.RESULT_OK : Activity.RESULT_CANCELED, summary);
        }
    }

    private static <T extends TextView> T find(View v, Class<T> type, String text) {
        if (type.isInstance(v) && (text == null || text.contentEquals(type.cast(v).getText()))) return type.cast(v);
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup)v;
            for (int i=0; i<g.getChildCount(); i++) {
                T child = find(g.getChildAt(i), type, text);
                if (child != null) return child;
            }
        }
        return null;
    }
}
