package app.linkedincockpit;

import android.content.Context;
import android.content.res.ColorStateList;
import android.view.Gravity;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/** Covers the feed until there is something to see: the logo over a thin moving line, and what went wrong if anything did. */
final class LoadingView extends FrameLayout {
    private final ProgressBar line;
    private final LinearLayout message;
    private final TextView text;
    private final Button again;

    LoadingView(Context context, Runnable retry) {
        super(context);
        setClickable(true); // so taps do not reach the page behind it

        LinearLayout middle = new LinearLayout(context);
        middle.setOrientation(LinearLayout.VERTICAL);
        middle.setGravity(Gravity.CENTER_HORIZONTAL);
        ImageView logo = new ImageView(context);
        logo.setImageResource(R.drawable.logo);
        logo.setBackgroundResource(R.drawable.round_button);
        middle.addView(logo, new LinearLayout.LayoutParams(dp(72), dp(72)));
        line = new ProgressBar(context, null, 0, android.R.style.Widget_Material_ProgressBar_Horizontal);
        line.setIndeterminate(true);
        LinearLayout.LayoutParams under = new LinearLayout.LayoutParams(dp(120), dp(16));
        under.topMargin = dp(20);
        middle.addView(line, under);
        addView(middle, new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER));

        message = new LinearLayout(context);
        message.setOrientation(LinearLayout.VERTICAL);
        message.setGravity(Gravity.CENTER_HORIZONTAL);
        message.setPadding(dp(32), 0, dp(32), 0);
        text = new TextView(context);
        text.setTextSize(16);
        text.setGravity(Gravity.CENTER);
        text.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        message.addView(text);
        again = new Button(context, null, 0, android.R.style.Widget_Material_Button_Borderless);
        again.setText("Try again");
        again.setAllCaps(false);
        again.setTextSize(16);
        again.setMinHeight(dp(48));
        again.setOnClickListener(v -> retry.run());
        message.addView(again, new LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT));
        LayoutParams below = new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER_VERTICAL);
        below.topMargin = dp(64); // from the middle of the screen, past the logo and the line
        addView(message, below);
        // The message starts under the logo, however many lines it has.
        message.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> v.setTranslationY((b - t) / 2f + dp(8)));
        loading();
    }

    void loading() {
        line.setVisibility(VISIBLE);
        message.setVisibility(INVISIBLE);
        setContentDescription("Loading LinkedIn");
    }

    /** The line keeps moving while there is still something to wait for. */
    void say(String words, boolean waiting) {
        line.setVisibility(waiting ? VISIBLE : INVISIBLE);
        message.setVisibility(VISIBLE);
        setContentDescription(null);
        text.setText(words);
    }

    /** Colors come from the phone's light or dark theme, which can change while this is showing. */
    void matchTheme() {
        setBackgroundColor(getContext().getColor(R.color.card));
        text.setTextColor(getContext().getColor(R.color.words));
        int accent = getContext().getColor(R.color.accent);
        again.setTextColor(accent);
        line.setIndeterminateTintList(ColorStateList.valueOf(accent));
    }

    private int dp(int size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }
}
