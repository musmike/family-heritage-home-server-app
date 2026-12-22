package com.musmike.familyheritage.gedcom.service;

import com.musmike.familyheritage.gedcom.dto.ImportApplyProgressDto;
import org.springframework.stereotype.Service;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

@Service
public class GedcomImportProgressService {
    private final ConcurrentMap<Long, ImportApplyProgressDto> progressBySession = new ConcurrentHashMap<>();

    public boolean start(Long sessionId) {
        ImportApplyProgressDto queued = new ImportApplyProgressDto(sessionId, "QUEUED", 0, "Oczekiwanie na zapis", null);
        final boolean[] started = {false};
        progressBySession.compute(sessionId, (id, current) -> {
            if (current == null || "FAILED".equals(current.status()) || "NOT_STARTED".equals(current.status())) {
                started[0] = true;
                return queued;
            }
            return current;
        });
        return started[0];
    }

    public void update(Long sessionId, String status, int progress, String message, String error) {
        progressBySession.put(sessionId, new ImportApplyProgressDto(sessionId, status, progress, message, error));
    }

    public ImportApplyProgressDto get(Long sessionId) {
        return progressBySession.getOrDefault(sessionId,
                new ImportApplyProgressDto(sessionId, "NOT_STARTED", 0, "Zapis nie został uruchomiony", null));
    }
}
