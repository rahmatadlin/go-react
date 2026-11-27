package main

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// dbError: ubah error database jadi status code (404, 409, 500)
func dbError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		c.JSON(404, gin.H{"error": "employee not found"})
	case errors.Is(err, gorm.ErrDuplicatedKey):
		c.JSON(409, gin.H{"error": "email already exists"})
	default:
		c.JSON(500, gin.H{"error": err.Error()})
	}
}

// findEmployee: baca :id dari URL lalu cari di database.
// Kalau gagal, response error sudah dikirim dan ok = false.
func findEmployee(c *gin.Context) (employee Employee, ok bool) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(400, gin.H{"error": "invalid id"})
		return employee, false
	}
	if err := db.First(&employee, id).Error; err != nil {
		dbError(c, err)
		return employee, false
	}
	return employee, true
}

// GET /api/employees
func getEmployees(c *gin.Context) {
	employees := []Employee{} // bukan nil, supaya JSON jadi [] bukan null
	if err := db.Order("id").Find(&employees).Error; err != nil {
		dbError(c, err)
		return
	}
	c.JSON(200, employees)
}

// GET /api/employees/:id
func getEmployee(c *gin.Context) {
	if employee, ok := findEmployee(c); ok {
		c.JSON(200, employee)
	}
}

// POST /api/employees
func createEmployee(c *gin.Context) {
	var employee Employee
	if err := c.ShouldBindJSON(&employee); err != nil {
		c.JSON(400, gin.H{"error": err.Error()})
		return
	}
	employee.ID = 0 // abaikan id dari client, biar database yang membuat
	if err := db.Create(&employee).Error; err != nil {
		dbError(c, err)
		return
	}
	c.JSON(201, employee)
}

// PUT /api/employees/:id
func updateEmployee(c *gin.Context) {
	employee, ok := findEmployee(c)
	if !ok {
		return
	}
	id := employee.ID

	// JSON dari client menimpa data lama
	if err := c.ShouldBindJSON(&employee); err != nil {
		c.JSON(400, gin.H{"error": err.Error()})
		return
	}
	employee.ID = id // pastikan id tidak berubah

	if err := db.Save(&employee).Error; err != nil {
		dbError(c, err)
		return
	}
	c.JSON(200, employee)
}

// DELETE /api/employees/:id
func deleteEmployee(c *gin.Context) {
	employee, ok := findEmployee(c)
	if !ok {
		return
	}
	if err := db.Delete(&employee).Error; err != nil {
		dbError(c, err)
		return
	}
	c.JSON(200, gin.H{"message": "employee deleted"})
}
