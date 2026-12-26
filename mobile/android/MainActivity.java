package app.skymind.phone;

import android.app.Activity;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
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

    private static final int PHOTO = 726;
    private ValueCallback<Uri[]> photoCallback;
    private static final int VOICE = 725;
    private int listening;
    private int reading;
    private TextToSpeech speaker;
    private boolean speakerReady;
    private float speechRate=1.0f;
    private String pendingSpeech;

    private void transcript(int id, String text, String error) {
        if (listening != id) return;
        listening = 0;
        view.evaluateJavascript("window.skyTranscript("+id+","+JSONObject.quote(text)+","+JSONObject.quote(error)+",true)",null);
    }
    private void listen(int id) {
        listening = id;
        Intent recognizer = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak your SkyMind request")
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        try { startActivityForResult(recognizer, VOICE); }
        catch (ActivityNotFoundException | SecurityException e) {
            transcript(id,"","No speech service available. Try keyboard dictation.");
        }
    }
    @Override protected void onActivityResult(int code,int status,Intent data) {
        super.onActivityResult(code,status,data);
        if (code==PHOTO && photoCallback!=null) {
            Uri image=status==RESULT_OK && data!=null ? data.getData() : null;
            boolean allowed=image!=null && "content".equals(image.getScheme());
            photoCallback.onReceiveValue(allowed ? new Uri[]{image} : null);
            photoCallback=null;
            return;
        }
        if (code != VOICE || listening == 0) return;
        java.util.ArrayList<String> results = data == null ? null :
            data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (status == RESULT_OK && results!=null && !results.isEmpty()) {
            transcript(listening,results.get(0),"");
        } else transcript(listening,"",status==RESULT_CANCELED?"":"No speech detected. Try again.");
    }
    private void readDone(int id,boolean failed) {
        if (reading!=id || isDestroyed()) return;
        reading=0;
        pendingSpeech=null;
        view.evaluateJavascript("window.skyReadEnd("+id+","+failed+")",null);
    }
    private void speak(int id,String text) {
        reading=id;
        pendingSpeech=text;
        if (speakerReady) { play(); return; }
        if (speaker!=null) return;
        speaker = new TextToSpeech(this,status -> runOnUiThread(()->{
            if (isDestroyed() || speaker==null) return;
            if (status!=TextToSpeech.SUCCESS) {
                speaker.shutdown();
                speaker=null;
                readDone(reading,true);
                return;
            }
            speakerReady=true;
            speaker.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                @Override public void onStart(String key) {}
                @Override public void onDone(String key) {
                    if (key.endsWith(":last")) runOnUiThread(()->readDone(Integer.parseInt(key.split(":")[0]),false));
                }
                @Override public void onError(String key) {
                    runOnUiThread(()->readDone(Integer.parseInt(key.split(":")[0]),true));
                }
            });
            if (reading!=0) play();
        }));
    }
    private void play() {
        speaker.setSpeechRate(speechRate);
        int limit=TextToSpeech.getMaxSpeechInputLength()-1;
        for (int start=0;start<pendingSpeech.length();) {
            int end=Math.min(start+limit,pendingSpeech.length());
            if (Character.isHighSurrogate(pendingSpeech.charAt(end-1))) end--;
            String key=reading+":"+(end==pendingSpeech.length()?"last":Integer.toString(start));
            if (speaker.speak(pendingSpeech.substring(start,end),start==0?TextToSpeech.QUEUE_FLUSH:TextToSpeech.QUEUE_ADD,null,key)==TextToSpeech.ERROR) {
                readDone(reading,true);
                return;
            }
            start=end;
        }
    }
    private void stopReading() {
        if(reading!=0)readDone(reading,false);
        if(speaker!=null)speaker.stop();
    }
    @Override protected void onStop(){
        stopReading();
        super.onStop();
    }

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
        settings.setDomStorageEnabled(true);
        view.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> callback,FileChooserParams params){
                if (photoCallback!=null) return false;
                photoCallback=callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("image/*").putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/png","image/jpeg","image/webp"});
                try { startActivityForResult(picker,PHOTO); }
                catch(ActivityNotFoundException e){
                    photoCallback=null;
                    callback.onReceiveValue(null);
                    toast("No image picker available.");
                }
                return true;
            }
        });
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
            case "listen": listen(item.getInt("id")); return;
            case "cancelVoice":
            case "stopVoice":
                if (listening!=0 && listening==item.getInt("id")) {
                    transcript(listening,"","");
                    finishActivity(VOICE);
                }
                return;
            case "read": speechRate=(float)Math.max(.8,Math.min(1.3,item.optDouble("rate",1))); speak(item.getInt("id"),text); return;
            case "stopReading": stopReading(); return;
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
        if(speaker!=null)speaker.shutdown();
        if(photoCallback!=null) photoCallback.onReceiveValue(null);
        view.removeJavascriptInterface("SkyMindAndroid");
        view.destroy();
        super.onDestroy();
    }
}
