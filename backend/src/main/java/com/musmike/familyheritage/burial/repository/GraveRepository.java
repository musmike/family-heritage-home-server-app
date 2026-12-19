package com.musmike.familyheritage.burial.repository;

import com.musmike.familyheritage.burial.model.Cemetery;
import com.musmike.familyheritage.burial.model.Grave;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface GraveRepository extends JpaRepository<Grave, Long> {
    List<Grave> findByCemetery(Cemetery cemetery);

    @Modifying
    @Query(value = "DELETE FROM graves g WHERE g.cemetery_id IS NULL " +
            "AND NOT EXISTS (SELECT 1 FROM burials b WHERE b.grave_id = g.id)", nativeQuery = true)
    void deleteOrphanGraves();
}
