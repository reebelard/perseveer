package com.perseveer.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the app redraw the widget right after it writes widget.json. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void refresh(PluginCall call) {
        try { TodayWidget.updateAll(getContext()); } catch (Exception ignored) { }
        call.resolve();
    }
}
