package ru.garderob.local;

import android.app.job.*;
import android.os.*;

public final class UpdateJob extends JobService {
    private Thread worker;
    @Override public boolean onStartJob(JobParameters params) {
        worker=new Thread(() -> {
            Thread task=Thread.currentThread();
            try { Updates.notifyIfNew(this); }
            catch (Exception ignored) { /* Retry on the next scheduled check. */ }
            new Handler(Looper.getMainLooper()).post(() -> {
                if (worker==task) {
                    worker=null;
                    jobFinished(params,false);
                }
            });
        });
        worker.start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (worker!=null) worker.interrupt();
        worker=null;
        return false;
    }
}
