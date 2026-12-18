package com.musmike.familyheritage.activity.repository;

import com.musmike.familyheritage.activity.model.ActivityLog;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ActivityLogRepository extends JpaRepository<ActivityLog, Long> {
}