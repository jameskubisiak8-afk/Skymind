package app.skymind.phone;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.provider.CalendarContract;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import org.json.*;

public final class MainActivity extends Activity {
    private WebView view;
    private boolean ready;
    private String pending;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        view = new WebView(this);
        view.setBackgroundColor(0xff0b0c16);
        if (Build.VERSION.SDK_INT >= 35) {
            view.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets p = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(p.left,p.top,p.right,p.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(view);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {return true;}
            @Override public void onPageFinished(WebView w,String url) {
                ready = true;
                deliver();
            }
        });
        view.addJavascriptInterface(new Bridge(),"SkyMindAndroid");
        readLink(getIntent());
        view.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        readLink(intent);
    }
    private void readLink(Intent intent) {
        Uri data = intent.getData();
        if (data == null || !"skymind".equals(data.getScheme()) || !"plan".equals(data.getHost())) return;
        String code = data.getLastPathSegment();
        if (code != null && code.matches("[A-Za-z0-9_-]{1,6000}")) {
            pending=code;
            deliver();
        }
    }
    private void deliver() {
        if (ready && pending!=null) {
            view.evaluateJavascript("window.skyReceive("+JSONObject.quote(pending)+")",null);
            pending=null;
        }
    }
    private void toast(String message){
        Toast.makeText(this,message,Toast.LENGTH_LONG).show();
    }
    public final class Bridge {
        @JavascriptInterface public void perform(String raw) {
            if (raw==null || raw.length()>10000) return;
            runOnUiThread(()->{
                try { launch(new JSONObject(raw)); }
                catch(ActivityNotFoundException e){toast("No compatible app found. Try another action or copy the text.");}
                catch(Exception e){toast("Cannot open this action. Review the details.");}
            });
        }
    }
    private void launch(JSONObject item) throws JSONException {
        String type=item.getString("type");
        String text=item.optString("message");
        String phone=item.optString("phone").replaceAll("[ ()-]","");
        Intent intent;
        switch(type) {
            case "sms":
            case "call":
                boolean call=type.equals("call");
                if ((call || !phone.isEmpty()) && !phone.matches("[+]?[0-9]{3,15}")) return;
                intent=new Intent(call?Intent.ACTION_DIAL:Intent.ACTION_SENDTO,Uri.parse((call?"tel:":"smsto:")+phone));
                if(!call)intent.putExtra("sms_body",text);
                break;
            case "email":
                String email=item.getString("email");
                if(!android.util.Patterns.EMAIL_ADDRESS.matcher(email).matches())return;
                intent=new Intent(Intent.ACTION_SENDTO,Uri.parse("mailto:"+Uri.encode(email,"@")+"?subject="+Uri.encode(item.optString("subject"))+"&body="+Uri.encode(text)));
                intent.putExtra(Intent.EXTRA_SUBJECT,item.optString("subject")).putExtra(Intent.EXTRA_TEXT,text);
                break;
            case "maps":
                intent=new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.google.com/maps/dir/?api=1&destination="+Uri.encode(item.getString("destination"))));
                break;
            case "calendar":
                intent=new Intent(Intent.ACTION_INSERT,CalendarContract.Events.CONTENT_URI)
                    .putExtra(CalendarContract.Events.TITLE,item.getString("title"))
                    .putExtra(CalendarContract.Events.EVENT_LOCATION,item.optString("destination"))
                    .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME,item.getLong("from"))
                    .putExtra(CalendarContract.EXTRA_EVENT_END_TIME,item.getLong("to"));
                break;
            case "share":
                intent=Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Share text");
                break;
            case "chat":
            case "copy":
                ClipboardManager clipboard=getSystemService(ClipboardManager.class);
                clipboard.setPrimaryClip(ClipData.newPlainText("SkyMind",text));
                if(type.equals("copy"))return;
                intent=new Intent(Intent.ACTION_VIEW,Uri.parse("https://chatgpt.com/"));
                break;
            default: return;
        }
        startActivity(intent);
    }
    @Override public void onDestroy() {
        view.removeJavascriptInterface("SkyMindAndroid");
        view.destroy();
        super.onDestroy();
    }
}
