package com.musmike.familyheritage.gedcom.dto;

public record ImportApplyProgressDto(Long sessionId, String status, int progress, String message, String error) {}
